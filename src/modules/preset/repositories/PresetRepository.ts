import {
    Injectable,
    Inject,
    ExternalPresetProvider,
    GithubPresetProvider,
    LogService,
    PresetRepository as CorePresetRepository,
    FILE_SYSTEM_DRIVER_KEY
} from "@wocker/core";
import {FileSystemDriver} from "@wocker/helpers";
import {InternalPresetProvider} from "../providers/InternalPresetProvider";


@Injectable("PRESET_REPOSITORY")
export class PresetRepository extends CorePresetRepository {
    public constructor(
        @Inject(FILE_SYSTEM_DRIVER_KEY)
        driver: FileSystemDriver,
        logService: LogService,
        githubProvider: GithubPresetProvider,
        externalProvider: ExternalPresetProvider,
        internalProvider: InternalPresetProvider
    ) {
        super(driver, logService, githubProvider, externalProvider);

        this.register(internalProvider);
    }
}
