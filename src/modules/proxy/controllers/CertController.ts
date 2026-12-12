import {
    Controller,
    Description,
    Completion,
    Command,
    Param,
    Option
} from "@wocker/core";
import {CertService} from "../services/CertService";
import {CaService} from "../services/CaService";
import {ProjectService} from "../../project";


@Controller()
@Description("Cert commands")
export class CertController {
    public constructor(
        protected readonly projectService: ProjectService,
        protected readonly certService: CertService,
        protected readonly caService: CaService
    ) {}

    @Command("ca")
    @Description("Show root CA status")
    public async ca(): Promise<string> {
        return this.caService.status();
    }

    @Command("certs")
    @Description("Show certs")
    public async list(): Promise<string> {
        return this.certService.list();
    }

    @Command("cert:generate [cert]")
    @Description("Generate cert")
    public async createCert(
        @Param("cert")
        certName?: string,
        @Option("dns", "d")
        @Description("DNS for cert")
        dns?: string[]
    ): Promise<void> {
        await this.certService.generate(certName, dns);
    }

    @Command("cert:use [cert]")
    @Description("Use cert")
    public async use(
        @Param("cert")
        certName?: string,
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        await this.certService.use(project, certName);
    }

    @Command("cert:remove")
    @Description("Remove cert")
    public async remove(
        @Option("name", "n")
        @Description("The name of the project")
        name?: string
    ): Promise<void> {
        const project = this.projectService.get(name);

        await this.certService.remove(project);
    }

    @Command("cert:delete <cert>")
    @Description("Delete cert")
    public async delete(
        @Param("cert")
        cert: string
    ): Promise<void> {
        await this.certService.delete(cert);
    }

    @Completion("cert", "cert:use [cert]")
    @Completion("cert", "cert:delete <cert>")
    public async existsNames(): Promise<string[]> {
        return Object.keys(await this.certService.getCertsMap());
    }

    @Completion("cert")
    public async existsOtherNames(): Promise<string[]> {
        return [];
    }
}
