import {
    Cli,
    Injectable,
    AppService,
    AppFileSystemService,
    StdoutService,
    LogService,
    Version,
    VersionRange,
    Container,
    Scanner,
    DynamicModule,
    PLUGIN_DIR_KEY,
    MODULE_KEY
} from "@wocker/core";
import CliTable from "cli-table3";
import FS from "fs";
import Path from "path";
import colors from "yoctocolors-cjs";
import {Plugin} from "../../../makes";
import {PackageManager, RegistryService} from "../../package-manager";
import {normalizePluginName, resolveLinkedPackage} from "../../../utils";
import {PLUGIN_VERSION_RANGE, ROOT_DIR} from "../../../env";


@Injectable()
export class PluginService {
    public constructor(
        protected readonly appService: AppService,
        protected readonly fs: AppFileSystemService,
        protected readonly pm: PackageManager,
        protected readonly registryService: RegistryService,
        protected readonly logService: LogService,
        protected readonly cli: Cli,
        protected readonly container: Container,
        protected readonly stdoutService: StdoutService
    ) {}

    public getPluginsTable(): string {
        const table = new CliTable({
            head: ["Name", "Env"],
            colWidths: [30]
        });

        if(this.appService.plugins.length === 0) {
            return colors.gray("No plugins installed");
        }

        for(const plugin of this.appService.plugins) {
            table.push([plugin.name, plugin.env]);
        }

        return table.toString();
    }

    public async checkPlugin(pluginName: string): Promise<boolean> {
        try {
            await this.import(pluginName);

            return true;
        }
        catch(err) {
            this.logService.error(err.message, {
                pluginName
            });
        }

        return false;
    }

    public async install(pluginName: string, version: string = "latest"): Promise<void> {
        const fullName = normalizePluginName(pluginName),
              localDir = resolveLinkedPackage(fullName, ROOT_DIR);

        if(localDir) {
            await this.useLocalPackage(fullName, localDir);
        }
        else {
            await this.installPackage(fullName, version);
        }

        if(!this.appService.hasPlugin(fullName)) {
            const plugin = await this.import(fullName);

            const scanner = new Scanner(this.container);

            await scanner.scan(
                this.getModuleDefinition(plugin)
            );

            const pluginModule = this.container.getModule(plugin.type);

            const module = pluginModule.get(MODULE_KEY);

            if(typeof module.onPluginInstall === "function") {
                await module.onPluginInstall();
            }

            this.appService.addPlugin(fullName, version);
        }

        this.stdoutService.write(`Plugin ${fullName} activated\n`);
    }

    public getModuleDefinition(plugin: Plugin): DynamicModule {
        return {
            module: plugin.type,
            providers: [
                {provide: PLUGIN_DIR_KEY, useValue: this.fs.path("plugins", plugin.name)}
            ]
        };
    }

    protected async useLocalPackage(fullName: string, localDir: string): Promise<void> {
        const {version} = JSON.parse(FS.readFileSync(Path.join(localDir, "package.json"), "utf8"));

        if(!VersionRange.parse(PLUGIN_VERSION_RANGE).match(version, true)) {
            this.stdoutService.write(colors.yellow(`Local ${fullName}@${version} is outside the supported range ${PLUGIN_VERSION_RANGE}\n`));
        }

        if(!await this.checkPlugin(fullName)) {
            throw new Error(`Failed to load local plugin ${fullName} from ${localDir}. Is it built?`);
        }

        this.stdoutService.write(`Using local ${fullName} from ${localDir}\n`);
    }

    protected async installPackage(fullName: string, version: string): Promise<void> {
        const currentVersion = await this.getCurrentVersion(fullName),
              wRule = VersionRange.parse(PLUGIN_VERSION_RANGE),
              rule = VersionRange.parse(version === "latest" || !version ? "x" : version);

        const packageInfo = await this.registryService.getPackageInfo(fullName);

        const versions = Object.keys(packageInfo.versions)
            .filter((version) => {
                return wRule.match(version, true) && rule.match(version, true);
            })
            .sort((a, b) => {
                return Version.parse(b).compare(a);
            });

        const bestSatisfyingVersion =
            versions.find((version) => rule.match(version)) ??
            versions.find((version) => rule.match(version, true));

        if(!bestSatisfyingVersion) {
            throw new Error(`No matching version found for ${fullName}@${version}.`);
        }

        if((!currentVersion || currentVersion !== bestSatisfyingVersion) || !await this.checkPlugin(fullName)) {
            await this.pm.install(fullName, bestSatisfyingVersion);
        }
    }

    public async uninstall(pluginName: string, force?: boolean): Promise<void> {
        const fullName = normalizePluginName(pluginName);

        if(!this.appService.hasPlugin(fullName)) {
            this.stdoutService.write(`Plugin ${fullName} is not installed\n`);
            return;
        }

        try {
            const plugin = await this.import(fullName),
                  module = this.container.getModule(plugin.type).get(MODULE_KEY);

            if(typeof module.onPluginUninstall === "function") {
                await module.onPluginUninstall();
            }
        }
        catch(err) {
            if(!force) {
                throw err;
            }

            this.logService.warn(`Uninstall hook of ${fullName} failed: ${err.message}`);
        }

        if(!resolveLinkedPackage(fullName, ROOT_DIR) && await this.checkPlugin(fullName)) {
            await this.pm.uninstall(fullName);
        }

        this.appService.removePlugin(fullName);

        this.stdoutService.write(`Plugin ${fullName} deactivated\n`);
    }

    public async import(name: string): Promise<Plugin> {
        const {default: type} = await import(name);

        return new Plugin(type);
    }

    public async update(): Promise<void> {
        if(this.appService.plugins.length === 0) {
            this.stdoutService.write("No plugins installed\n");
            return;
        }

        for(const plugin of this.appService.plugins) {
            this.stdoutService.write(`Checking ${plugin.name}...\n`);

            try {
                await this.install(plugin.name, plugin.env);
            }
            catch(err) {
                this.stdoutService.write(`${err.message}\n`);

                this.logService.error(err.message);
            }
        }

        this.stdoutService.write("Done\n");
    }

    protected async getCurrentVersion(name: string): Promise<string|null> {
        try {
            const packages = await this.pm.getPackages(),
                  package1  = packages.find((p) => p.name === name);

            if(package1) {
                return package1.version;
            }
        }
        catch(err) {
            this.logService.error(`Failed to get current version of "${name}"`);
        }

        return null;
    }
}
