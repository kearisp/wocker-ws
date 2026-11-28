import {
    Controller,
    Command,
    Description,
    Option,
    Param,
    AppService,
    AppFileSystemService,
    FileSystemManager,
    ProcessService,
    StdoutService,
    EventService,
    FileSystem,
    Project,
    ProjectType,
    ProjectLayerType,
    Completion,
    isSensitivePath,
    EnvConfig
} from "@wocker/core";
import {DockerService} from "@wocker/docker-module";
import {Volume} from "@wocker/helpers";
import {promptConfirm, promptSelect, promptInput} from "@wocker/prompts";
import OS from "os";
import Path from "path";
import CliTable3 from "cli-table3";
import colors from "yoctocolors-cjs";
import {ConfigTable} from "../makes/ConfigTable";
import {PresetService} from "../../preset";
import {ProjectService} from "../services/ProjectService";


@Controller()
@Description("Project commands")
export class ProjectController {
    public constructor(
        protected readonly appService: AppService,
        protected readonly fs: AppFileSystemService,
        protected readonly processService: ProcessService,
        protected readonly stdoutService: StdoutService,
        protected readonly projectService: ProjectService,
        protected readonly presetService: PresetService,
        protected readonly eventService: EventService,
        protected readonly dockerService: DockerService
    ) {}

    @Completion("name")
    protected async getProjectNames(): Promise<string[]> {
        const projects = this.projectService.search();

        return projects.map((project) => {
            return project.name;
        });
    }

    @Completion("script")
    public async getScriptNames(): Promise<string[]> {
        try {
            const project = this.projectService.get();

            return Object.keys(project.scripts);
        }
        catch(err) {
            return [];
        }
    }

    @Command("init")
    @Description("Project initialisation")
    public async init(
        @Option("name", "n")
        @Description("The name of the project")
        name: string,
        @Option("type", "t")
        @Description("The type of the project")
        type: ProjectType
    ): Promise<void> {
        const cwd = this.processService.pwd();

        if(!this.appService.isAllowedPath(cwd)) {
            const trust = await promptConfirm({
                message: [
                    "",
                    `You're initialising a project in:`,
                    `  ${cwd}`,
                    "",
                    "Do you trust the authors of the code in this directory?"
                ].join("\n"),
                default: false
            });

            if(!trust) {
                throw new Error("Aborted");
            }

            if(isSensitivePath(cwd)) {
                const confirmation = await promptInput({
                    required: true,
                    type: "text",
                    message: [
                        "",
                        "You are granting mount access to a sensitive path:",
                        `  ${cwd}`,
                        "",
                        "Type the path again to confirm"
                    ].join("\n"),
                    validate: (value: string) => value === cwd || `Input doesn't match "${cwd}"`
                });

                if(confirmation !== cwd) {
                    throw new Error(`Confirmation doesn't match "${cwd}", aborting`);
                }
            }

            this.appService.config.addMountAllow(cwd);
            this.appService.save();
        }

        const fs = new FileSystem(cwd);

        let project = this.projectService.searchOne({
            path: fs.path()
        });

        if(!project) {
            project = new Project(
                fs.basename(),
                fs.path()
            );
        }

        project.path = fs.path();

        if(name) {
            project.name = name;
        }

        if(!name || !project.name) {
            project.name = await promptInput({
                required: "Project name is required",
                message: "Project name",
                type: "text",
                default: project.name || Path.basename(project.path),
                validate: (name) => {
                    if(typeof name !== "string") {
                        return true;
                    }

                    const otherProject = this.projectService.searchOne({
                        name
                    });

                    if(otherProject && otherProject.path !== project.path) {
                        return `Project "${name}" already exists`;
                    }

                    return true;
                }
            });

            project.addDomain(project.containerName);
        }

        if(type) {
            project.type = type;
        }

        const mapTypes = this.appService.getProjectTypes();

        if(!type || !project.type || !mapTypes[project.type]) {
            project.type = await promptSelect<ProjectType>({
                message: "Project type",
                required: true,
                options: mapTypes,
                default: project.type as ProjectType
            });
        }

        switch(project.type) {
            case ProjectType.DOCKERFILE: {
                const files = fs.readdir();

                const dockerfiles = files.filter((fileName: string) => {
                    if(new RegExp("^(.*)\\.dockerfile$").test(fileName)) {
                        return true;
                    }

                    return new RegExp("^Dockerfile(\\..*)?").test(fileName);
                });

                if(dockerfiles.length === 0) {
                    throw new Error("Dockerfiles not found");
                }

                project.dockerfile = await promptSelect({
                    message: "Dockerfile",
                    required: true,
                    options: dockerfiles.map((dockerfile) => {
                        return {
                            value: dockerfile
                        };
                    }),
                    default: project.dockerfile
                });
                break;
            }

            case ProjectType.IMAGE: {
                project.image = await promptInput({
                    message: "Image name",
                    required: true,
                    default: project.image
                });
                break;
            }

            case ProjectType.COMPOSE: {
                const composeFiles = fs.readdir().filter((file: string) => {
                    return /docker-compose\./.test(file);
                });

                if(composeFiles.length === 0) {
                    throw new Error("docker-compose files not found")
                }

                project.composefile = await promptSelect({
                    message: "Docker compose",
                    required: true,
                    options: composeFiles,
                    default: project.composefile
                });
                break;
            }

            case ProjectType.PRESET:
                break;

            default:
                throw new Error("Invalid project type");
        }

        await this.eventService.emit("project:init", project);

        project.save();
    }

    @Command("destroy [name]")
    @Description("Permanently destroy a project")
    public async destroy(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string,
        @Option("yes", "y")
        @Description("Skip confirmation prompt")
        yes?: boolean
    ): Promise<void> {
        const project = this.projectService.get(name);

        if(!yes) {
            const confirm = await promptConfirm({
                message: `Are you sure you want to ${colors.red(`delete "${colors.bold(project.name)}"`)}? This action cannot be undone.`,
                default: false
            });

            if(!confirm) {
                throw new Error("Aborted");
            }
        }

        await this.projectService.stop(project);

        this.appService.removeProject(project.name);
        this.fs.rm(`projects/${project.name}`, {
            recursive: true
        });
    }

    @Command("start")
    @Description("Starting project")
    public async start(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string,
        @Option("restart", "r")
        @Description("Restarting project")
        restart?: boolean,
        @Option("build", "b")
        @Description("Build")
        build?: boolean,
        @Option("attach", "a")
        @Description("Attach")
        attach?: boolean,
        @Option("detach", "d")
        @Description("Detach")
        detach?: boolean
    ): Promise<void> {
        const project = this.projectService.get(name);

        await this.projectService.start(project, restart, build, attach, detach);
    }

    @Command("stop")
    @Description("Stopping project")
    public async stop(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        await this.projectService.stop(project);
    }

    @Command("ps")
    @Description("Projects list")
    public async projectList(
        @Option("all", "a")
        @Description("All projects")
        all: boolean
    ): Promise<string> {
        const table = new CliTable3({
            head: ["Name", "Type", "Path", "Status"],
            colAligns: ["left", "center", "left", "center"]
        });

        const projects = this.projectService.search();

        for(const project of projects) {
            const container = await this.dockerService.getContainer(project.containerName);

            if(!container) {
                if(all) {
                    table.push([project.name, project.type, project.path, "-"]);
                }

                continue;
            }

            const {
                State: {
                    Status= "stopped"
                } = {}
            } = await container.inspect();

            table.push([project.name, project.type, project.path, Status]);
        }

        return table.toString();
    }

    @Command("build-args")
    @Description("Show build args of the project")
    public async buildArgsList(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string,
        @Option("service", "s")
        @Description("The name of the service")
        service?: string
    ): Promise<string> {
        const project = this.projectService.get(name),
              withServices = project.type === ProjectType.COMPOSE || this.appService.isExperimentalEnabled("projectComposeType");

        const table = new ConfigTable();

        const columns: ConfigTable.ColumnName[] = ["layer", "key", "value"];

        if(withServices) {
            columns.push("service");
        }

        const stringify = (value: unknown): string => {
            return typeof value === "string" ? value : JSON.stringify(value);
        };

        for(const [scope, config] of project.layers()) {
            for(const key in config.buildArgs) {
                const overridden = project.origin(["buildArgs", key]) !== scope;

                if(overridden && !this.processService.stdout.isTTY) {
                    continue;
                }

                table.push({
                    overridden,
                    layer: scope,
                    key,
                    value: stringify(config.buildArgs[key]),
                    service: "-"
                });
            }

            if(!withServices) {
                continue;
            }

            for(const serviceName in config.services) {
                if(service && service !== serviceName) {
                    continue;
                }

                if(!config.services[serviceName].buildArgs) {
                    continue;
                }

                for(const key in config.services[serviceName].buildArgs) {
                    const overridden = project.origin(["services", serviceName, "buildArgs", key]) !== scope;

                    if(overridden && !this.processService.stdout.isTTY) {
                        continue;
                    }

                    table.push({
                        overridden,
                        layer: scope,
                        key,
                        value: stringify(config.services[serviceName].buildArgs[key]),
                        service: serviceName
                    });
                }
            }
        }

        if(table.length === 0) {
            return colors.gray("No build args found!");
        }

        return table.show(columns).toString();
    }

    @Command("build-args:get [...buildArgs]")
    @Description("Get build args")
    public async buildArgsGet(
        @Param("buildArgs")
        args: string[],
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<string> {
        const project = this.projectService.get(name);

        const table = new ConfigTable();

        for(const key of args) {
            for(const [scope, config] of project.layers()) {
                if(config.buildArgs && key in config.buildArgs) {
                    const overridden = scope !== project.origin(["buildArgs", key]);

                    if(overridden && !this.processService.stdout.isTTY) {
                        continue;
                    }

                    const value = config.buildArgs[key];

                    table.push({
                        overridden,
                        layer: scope,
                        key,
                        value: typeof value === "string" ? value : JSON.stringify(value)
                    });
                }

                if(config.services) {
                    for(const [serviceName, service] of Object.entries(config.services)) {
                        if(!service.buildArgs || !(key in service.buildArgs)) {
                            continue;
                        }

                        const overridden = project.origin(["services", serviceName, "buildArgs", key]) !== scope;

                        if(overridden && !this.processService.stdout.isTTY) {
                            continue;
                        }

                        const value = service.buildArgs[key];

                        table.push({
                            overridden,
                            layer: scope,
                            key,
                            service: serviceName,
                            value: typeof value === "string" ? value : JSON.stringify(value)
                        });
                    }
                }
            }
        }

        if(table.length === 0) {
            return colors.gray("No build args found!");
        }

        return table.toString();
    }

    @Command("build-args:set [...buildArgs]")
    @Description("Set build args for the project")
    public async buildArgsSet(
        @Param("buildArgs")
        args: string[],
        @Option("name", "n")
        @Description("The name of the project")
        name?: string,
        @Option("service", "s")
        @Description("The name of the service")
        service?: string,
        @Option("local", "l")
        local?: boolean
    ): Promise<void> {
        const project = this.projectService.get(name),
              config = project.layer(local ? ProjectLayerType.REPOSITORY : ProjectLayerType.DATA);

        const buildArgs: Project["buildArgs"] = args.reduce((env, config) => {
            let [, key = "", value = ""] = config.split(/^([^=]+)=(.*)$/);

            key = key.trim();
            value = value.trim();

            if(key) {
                env[key] = value;
            }

            return env;
        }, {});

        for(const key in buildArgs) {
            config.setBuildArg(key, buildArgs[key], service);
        }

        project.save();
    }

    @Command("build-args:unset [...buildArgs]")
    @Description("Remove build args for the project")
    public async buildArgsUnset(
        @Param("buildArgs")
        args: string[],
        @Option("name", "n")
        @Description("The name of the project")
        name?: string,
        @Option("service", "s")
        @Description("The name of the service")
        service?: string,
        @Option("local", "l")
        local?: boolean
    ): Promise<void> {
        const project = this.projectService.get(name),
              config = project.layer(local ? ProjectLayerType.REPOSITORY : ProjectLayerType.DATA);

        const buildArgs: Project["buildArgs"] = args.reduce((env, config) => {
            let [, key = "", value = ""] = config.split(/^([^=]+)(?:=(.*))?$/);

            key = key.trim();
            value = value.trim();

            env[key] = value;

            return env;
        }, {});

        for(const key in buildArgs) {
            config.unsetBuildArg(key, service);
        }

        project.save();
    }

    @Command("domains")
    @Description("Project domain list")
    public async domains(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<string> {
        const project = this.projectService.get(name);

        const table = new CliTable3({
            head: [colors.yellow("Domain")]
        });

        for(const domain of project.domains) {
            table.push([domain]);
        }

        return table.toString();
    }

    @Command("domain:add [...domains]")
    @Description("Adding project domain")
    public async addDomain(
        @Param("domains")
        addDomains: string[],
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        for(const domain of addDomains) {
            project.addDomain(domain);
        }

        project.save();

        await this.eventService.emit("project:add-domain", project, addDomains);

        // const container = await this.dockerService.getContainer(`${project.name}.workspace`);

        // if(container) {
        //     await this.projectService.stop(project);
        //     await this.projectService.start(project);
        // }
    }

    @Command("domain:set [...domains]")
    @Description("Setting project domains")
    public async setDomains(
        @Param("domains")
        domains: string[],
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        project.clearDomains();

        for(const domain of domains) {
            project.addDomain(domain);
        }

        project.save();

        // const container = await this.dockerService.getContainer(`${project.name}.workspace`);
        //
        // if(container) {
        //     await this.projectService.stop(project);
        //     await this.projectService.start(project);
        // }
    }

    @Command("domain:remove [...domains]")
    @Description("Removing project domain")
    public async removeDomain(
        @Param("domains")
        removeDomains: string[],
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        for(const domain of removeDomains) {
            project.removeDomain(domain);
        }

        project.save();
    }

    @Command("domain:clear")
    @Description("Clearing project domain")
    public async clearDomain(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        project.clearDomains();

        project.save();

        // const container = await this.dockerService.getContainer(`${project.name}.workspace`);
        //
        // if(container) {
        //     await this.projectService.stop(project);
        //     await this.projectService.start(project);
        // }
    }

    @Command("ports")
    @Description("List of ports")
    public async ports(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<string> {
        const project = this.projectService.get(name);

        const table = new CliTable3({
            head: ["Ports"]
        });

        for(const port of project.ports || []) {
            table.push([port]);
        }

        return table.toString();
    }

    @Command("port:add <host-port>:<container-port>")
    @Description("Add port")
    public async addPort(
        @Param("host-port")
        hostPort: string,
        @Param("container-port")
        containerPort: string,
        @Option("name", {
            type: "string",
            alias: "n",
            description: "The name of the project"
        })
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        project.linkPort(parseInt(hostPort), parseInt(containerPort));

        project.save();
    }

    @Command("port:remove <host-port>:<container-port>")
    @Description("Remove port")
    public async removePort(
        @Param("host-port")
        hostPort: string,
        @Param("container-port")
        containerPort: string,
        @Option("name", {
            type: "string",
            alias: "n",
            description: "The name of the project"
        })
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        project.unlinkPort(parseInt(hostPort), parseInt(containerPort));

        project.save();
    }

    @Command("port:clear")
    @Description("Clear ports")
    public async clearPorts(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        if(project.ports) {
            project.ports = [];

            project.save();
        }
    }

    @Command("config")
    @Description("List of environment variables")
    public async configList(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string,
        @Option("global", "g")
        global?: boolean,
        @Option("service", "s")
        @Description("The name of the service")
        service?: string
    ): Promise<string> {
        const table = new ConfigTable();

        const columns: ConfigTable.ColumnName[] = ["layer", "key", "value"];

        if(global) {
            for(const i in this.appService.config.env) {
                table.push({
                    layer: ProjectLayerType.GLOBAL,
                    key: i,
                    value: this.appService.config.env[i]
                });
            }
        }
        else {
            const project = this.projectService.get(name),
                  withServices = project.type === ProjectType.COMPOSE || this.appService.isExperimentalEnabled("projectComposeType");

            if(withServices) {
                columns.push("service");
            }

            for(const [scope, config] of project.layers()) {
                for(const key in config.env) {
                    const overridden = scope !== project.origin(["env", key]);

                    if(overridden && !this.processService.stdout.isTTY) {
                        continue;
                    }

                    table.push({
                        overridden,
                        layer: scope,
                        key,
                        value: config.env[key],
                        service: "-"
                    });
                }

                if(withServices) {
                    for(const serviceName in config.services) {
                        if(service && service !== serviceName) {
                            continue;
                        }

                        if(!config.services[serviceName].env) {
                            continue;
                        }

                        for(const key in config.services[serviceName].env) {
                            const overridden = project.origin(["services", serviceName, "env", key]) !== scope;

                            if(overridden && !this.processService.stdout.isTTY) {
                                continue;
                            }

                            table.push({
                                overridden,
                                layer: scope,
                                key,
                                value: config.services[serviceName].env[key],
                                service: serviceName
                            });
                        }
                    }
                }
            }
        }

        if(table.length === 0) {
            return colors.gray("No environment variables found.");
        }

        return table.show(columns).toString();
    }

    @Command("config:get [...key]")
    @Description("Get environment variable")
    public async configGet(
        @Param("key")
        keys: string[],
        @Option("name", "n")
        @Description("The name of the project")
        name: string,
        @Option("global", "g")
        global: boolean
    ): Promise<string> {
        const table = new ConfigTable();

        if(global) {
            for(const key of keys) {
                const value = this.appService.config.getEnv(key, "");

                if(!value) {
                    continue;
                }

                table.push({
                    layer: ProjectLayerType.GLOBAL,
                    key,
                    value
                });
            }
        }
        else {
            const project = this.projectService.get(name);

            for(const key of keys) {
                for(const [scope, config] of project.layers()) {
                    if(!Object.prototype.hasOwnProperty.call(config.env, key)) {
                        continue;
                    }

                    const overridden = project.origin(["env", key]) !== scope;

                    if(overridden && !this.processService.stdout.isTTY) {
                        continue;
                    }

                    table.push({
                        overridden,
                        layer: scope,
                        key,
                        value: config.env[key]
                    });
                }
            }
        }

        if(table.length === 0) {
            return colors.gray("No environment variables found.");
        }

        return table.toString();
    }

    @Command("config:set [...configs]")
    @Description("Setting env variables")
    public async configSet(
        @Param("configs")
        variables: string[],
        @Option("global", "g")
        global: boolean,
        @Option("local", "l")
        local: boolean,
        @Option("name", "n")
        @Description("The name of the project")
        name: string,
        @Option("service", "s")
        @Description("The name of the service")
        service?: string
    ): Promise<void> {
        const env: EnvConfig = variables.reduce((res: EnvConfig, variable) => {
            let [, key = "", value = ""] = /^([^=]+)=(.*)$/.exec(variable) || [];

            key = key.trim();
            value = value.trim();

            res[key] = value;

            return res;
        }, {});

        if(global) {
            for(const [key, value] of Object.entries(env)) {
                if(!value) {
                    console.info(colors.yellow(`No value for "${key}"`));
                    continue;
                }

                this.appService.setEnv(key, value);
            }

            return;
        }

        const project = this.projectService.get(name),
              config = project.layer(local ? ProjectLayerType.REPOSITORY : ProjectLayerType.DATA);

        for(const [key, value] of Object.entries(env)) {
            if(!key) {
                continue;
            }

            if(!value) {
                console.info(colors.yellow(`No value for "${key}"`));
                continue;
            }

            config.setEnv(key, value, service);
        }

        project.save();
    }

    @Command("config:unset [...configs]")
    @Description("Unset environment variable")
    public async configUnset(
        @Param("configs")
        configs: string[],
        @Option("global", "g")
        global?: boolean,
        @Option("local", "l")
        local?: boolean,
        @Option("name", "n")
        @Description("The name of the project")
        name?: string,
        @Option("service", "s")
        @Description("The name of the service")
        service?: string
    ): Promise<void> {
        const env: Project["env"] = configs.reduce((env, config) => {
            const [key] = config.split("=");

            env[key.trim()] = null;

            return env;
        }, {});

        if(global) {
            for(const i in env) {
                this.appService.unsetEnv(i);
            }
            return;
        }

        const project = this.projectService.get(name),
              config = project.layer(local ? ProjectLayerType.REPOSITORY : ProjectLayerType.DATA);

        for(const i in env) {
            config.unsetEnv(i, service)
        }

        project.save();
    }

    @Command("volumes")
    @Description("List of volumes")
    public async volumeList(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<string> {
        const project = this.projectService.get(name);

        const table = new CliTable3({
            head: ["Volume"]
        });

        const volumes = project.volumes || [];

        for(const volume of volumes) {
            table.push([volume]);
        }

        return table.toString();
    }

    @Command("volume:mount [...volumes]")
    @Description("Mount volume")
    public async volumeMount(
        @Param("volumes")
        volumes: string[],
        @Option("name", "n")
        @Description("The name of the project")
        name: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        if(Array.isArray(volumes) && volumes.length > 0) {
            for(const volume of volumes) {
                const parsedVolume = Volume.parse(volume);

                if(!parsedVolume.isHostPath()) {
                    continue;
                }

                const {source} = parsedVolume;
                const resolved = source.startsWith("~")
                    ? Path.join(OS.homedir(), source.slice(1))
                    : Path.resolve(project.path, source);

                if(!this.appService.isAllowedPath(resolved)) {
                    throw new Error(
                        `Mount path "${resolved}" is not allowed.\n` +
                        `Run "ws mount:allow ${resolved}" to allow it.`
                    );
                }
            }

            project.volumeMount(...volumes);

            project.save();
        }
    }

    @Command("volume:unmount [...volumes]")
    @Description("Unmount volume")
    public async volumeUnmount(
        @Param("volumes")
        volumes: string[],
        @Option("name", "n")
        @Description("The name of the project")
        name: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        if(Array.isArray(volumes) && volumes.length > 0) {
            project.volumeUnmount(...volumes);

            project.save();
        }
    }

    @Command("extra-hosts")
    @Description("List of extra hosts")
    public async extraHostList(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<string> {
        const project = this.projectService.get(name);

        if(!project.extraHosts) {
            return "No extra hosts found";
        }

        const table = new CliTable3({
            head: ["Host", "Domain"]
        });

        for(const host in project.extraHosts) {
            table.push([
                host, project.extraHosts[host]
            ]);
        }

        return table.toString();
    }

    @Command("extra-host:add <extraHost>:<extraDomain>")
    @Description("Adding extra host")
    public async addExtraHost(
        @Param("extraHost")
        extraHost: string,
        @Param("extraDomain")
        extraDomain: string,
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        project.addExtraHost(extraHost, extraDomain);

        project.save();
    }

    @Command("extra-host:remove <extraHost>")
    @Description("Removing extra host")
    public async removeExtraHost(
        @Param("extraHost")
        extraHost: string,
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        project.removeExtraHost(extraHost);

        project.save();
    }

    @Command("preset:eject")
    @Description("Eject preset files into the project")
    public async eject(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);
        const preset = this.presetService.get(project.preset);

        if(!preset) {
            throw new Error("Preset not found");
        }

        const confirm = await promptConfirm({
            message: "Confirm eject",
            default: false
        });

        if(!confirm) {
            return;
        }

        const copier = new FileSystemManager(
            preset.path,
            this.processService.pwd()
        );

        if(preset.dockerfile) {
            if(!copier.destination.exists(preset.dockerfile)) {
                copier.copy(preset.dockerfile);
            }

            project.type = ProjectType.DOCKERFILE;
            project.dockerfile = preset.dockerfile;
        }

        const files = copier.source.readdir("", {
            recursive: true
        });

        for(const path of files) {
            const stat = copier.source.stat(path),
                  dir = Path.dirname(path);

            if(stat.isFile() && path === "config.json") {
                continue;
            }

            if(stat.isFile() && path === preset.dockerfile) {
                continue;
            }

            if(copier.destination.exists(path)) {
                continue;
            }

            if(!copier.destination.exists(dir)) {
                copier.destination.mkdir(dir, {
                    recursive: true
                } as any);
            }

            copier.copy(path);
        }

        delete project.preset;
        delete project.image;

        project.save();
    }

    @Command("attach")
    @Description("Attach local standard input, output, and error streams to a running container")
    public async attach(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        await this.projectService.attach(project);
    }

    // noinspection BadExpressionStatementJS
    @Command("run <script> [...args]")
    @Description("Run script")
    public async run(
        @Param("script")
        script: string,
        @Param("args")
        args: string[],
        @Option("name", "n")
        @Description("The name of the project")
        name?: string,
        @Option("service", "s")
        @Description("The name of the service")
        service?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        await this.projectService.run(project, script, service, args);
    }

    @Command("exec [...command]")
    @Description("Execute command")
    public async exec(
        @Param("command")
        command?: string[],
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        await this.projectService.exec(project, command);
    }

    @Command("logs")
    @Description("Logs")
    public async logs(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string,
        @Option("follow", "f")
        @Description("Follow")
        follow?: boolean,
        @Option("timestamps", "T")
        @Description("With timestamps")
        timestamps?: boolean,
        @Option("tail", "t")
        @Description("Number of lines to show from the end of the logs")
        tail?: number
    ): Promise<void> {
        const project = this.projectService.get(name);

        await this.projectService.logs(project, follow, timestamps, tail);
    }
}
