import {
    Injectable,
    StdinService,
    StdoutService,
    StderrService
} from "@wocker/core";
import {exec, spawn} from "@wocker/helpers";
import {PackageManagerProvider} from "../types/PackageManagerProvider";
import {Package} from "../types/Package";


@Injectable()
export class PnpmProvider extends PackageManagerProvider {
    public constructor(
        protected readonly stdinService: StdinService,
        protected readonly stdoutService: StdoutService,
        protected readonly stderrService: StderrService
    ) {
        super();
    }

    public async getPackages(): Promise<Package[]> {
        const res = await exec("pnpm ls -g --json"),
              data = JSON.parse(res),
              dependencies = Array.isArray(data) ? data[0]?.dependencies : data.dependencies,
              packages: Package[] = [];

        if(dependencies) {
            for(const name in dependencies) {
                packages.push({
                    name,
                    version: dependencies[name].version
                });
            }
        }

        return packages;
    }

    public async install(name: string, version?: string): Promise<void> {
        const args = ["add", "-g", version ? `${name}@${version}` : name];

        this.stdoutService.write(`> pnpm ${args.join(" ")}\n`);

        await spawn("pnpm", args, {
            stdin: this.stdinService.stream,
            stdout: this.stdoutService.stream,
            stderr: this.stderrService.stream
        });
    }

    public async uninstall(name: string): Promise<void> {
        const args = ["remove", "-g", name];

        this.stdoutService.write(`> pnpm ${args.join(" ")}\n`);

        await spawn("pnpm", args, {
            stdin: this.stdinService.stream,
            stdout: this.stdoutService.stream,
            stderr: this.stderrService.stream
        });
    }
}
