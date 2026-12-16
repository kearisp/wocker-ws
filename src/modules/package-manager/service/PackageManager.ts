import {
    AppService,
    Injectable
} from "@wocker/core";
import {promptSelect} from "@wocker/prompts";
import {NpmProvider} from "../providers/NpmProvider";
import {PnpmProvider} from "../providers/PnpmProvider";
import {YarnProvider} from "../providers/YarnProvider";
import {PackageManagerProvider} from "../types/PackageManagerProvider";


@Injectable("PACKAGE_MANAGER_SERVICE")
export class PackageManager {
    public constructor(
        protected readonly appService: AppService,
        protected readonly npmProvider: NpmProvider,
        protected readonly pnpmProvider: PnpmProvider,
        protected readonly yarnProvider: YarnProvider
    ) {}

    public async getManager(): Promise<PackageManagerProvider> {
        if(!this.appService.config.pm) {
            this.appService.config.pm = await promptSelect({
                label: "Package manager:",
                options: [
                    {
                        label: "NPM",
                        value: "npm"
                    },
                    {
                        label: "PNPM",
                        value: "pnpm"
                    },
                    {
                        label: "YARN",
                        value: "yarn"
                    }
                ],
                required: true
            });

            this.appService.save();
        }

        switch(this.appService.config.pm) {
            case "npm":
                return this.npmProvider;

            case "pnpm":
                return this.pnpmProvider;

            case "yarn":
                return this.yarnProvider;
        }
    }

    public async getPackages(global?: boolean) {
        const pm = await this.getManager();

        return pm.getPackages(global);
    }

    public async install(name: string, version?: string): Promise<void> {
        const pm = await this.getManager();

        await pm.install(name, version);
    }

    public async uninstall(name: string): Promise<void> {
        const pm = await this.getManager();

        await pm.uninstall(name);
    }
}
