import {ExternalPresetProvider, GithubPresetProvider, Module} from "@wocker/core";
import DockerModule from "@wocker/docker-module";
import {PresetController} from "./controllers/PresetController";
import {PresetListener} from "./controllers/PresetListener";
import {InternalPresetProvider} from "./providers/InternalPresetProvider";
import {PresetRepository} from "./repositories/PresetRepository";
import {PresetService} from "./services/PresetService";


@Module({
    imports: [
        DockerModule
    ],
    controllers: [
        PresetController,
        PresetListener
    ],
    providers: [
        InternalPresetProvider,
        GithubPresetProvider,
        ExternalPresetProvider,
        PresetRepository,
        PresetService
    ],
    exports: [
        PresetRepository,
        PresetService
    ]
})
export class PresetModule {}

export {
    PresetRepository,
    PresetService
};
