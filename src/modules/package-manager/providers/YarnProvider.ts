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
export class YarnProvider extends PackageManagerProvider {
    public constructor(
        protected readonly stdinService: StdinService,
        protected readonly stdoutService: StdoutService,
        protected readonly stderrService: StderrService
    ) {
        super();
    }

    public async getPackages(): Promise<Package[]> {
        const res = await exec("yarn --cwd `yarn global dir` list --json --depth=0"),
              three = JSON.parse(res),
              packages: Package[] = [];

        for(const item of three.data.trees) {
            const [, name, version] = /^(.*)@(.*)$/.exec(item.name);

            packages.push({
                name,
                version
            });
        }

        return packages;
    }

    public async install(name: string, version?: string): Promise<void> {
        const args = ["global", "add", version ? `${name}@${version}` : name];

        this.stdoutService.write(`> yarn ${args.join(" ")}\n`);

        await spawn("yarn", args, {
            stdin: this.stdinService.stream,
            stdout: this.stdoutService.stream,
            stderr: this.stderrService.stream
        });
    }

    public async uninstall(name: string): Promise<void> {
        const args = ["global", "remove", name];

        this.stdoutService.write(`> yarn ${args.join(" ")}\n`);

        await spawn("yarn", args, {
            stdin: this.stdinService.stream,
            stdout: this.stdoutService.stream,
            stderr: this.stderrService.stream
        });
    }
}
