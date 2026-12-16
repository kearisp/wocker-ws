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
export class NpmProvider extends PackageManagerProvider {
    public constructor(
        protected readonly stdinService: StdinService,
        protected readonly stdoutService: StdoutService,
        protected readonly stderrService: StderrService
    ) {
        super();
    }

    public async getPackages(): Promise<Package[]> {
        const res = await exec("npm ls -g --json");

        const packages: Package[] = [],
              {dependencies} = JSON.parse(res);

        for(const name in dependencies) {
            packages.push({
                name: name,
                version: dependencies[name].version
            });
        }

        return packages;
    }

    public async install(name: string, version?: string): Promise<void> {
        const args = ["install", "-g", version ? `${name}@${version}` : name];

        this.stdoutService.write(`> npm ${args.join(" ")}\n`);

        await spawn("npm", args, {
            stdin: this.stdinService.stream,
            stdout: this.stdoutService.stream,
            stderr: this.stderrService.stream
        });
    }

    public async uninstall(name: string): Promise<void> {
        const args = ["uninstall", "-g", name];

        this.stdoutService.write(`> npm ${args.join(" ")}\n`);

        await spawn("npm", args, {
            stdin: this.stdinService.stream,
            stdout: this.stdoutService.stream,
            stderr: this.stderrService.stream
        });
    }
}
