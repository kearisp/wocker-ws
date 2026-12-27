import {
    Injectable,
    Inject,
    PresetProvider,
    PresetSource,
    FILE_SYSTEM_DRIVER_KEY
} from "@wocker/core";
import {FileSystem, FileSystemDriver} from "@wocker/helpers";
import {PRESETS_DIR} from "../../../env";


@Injectable()
export class InternalPresetProvider extends PresetProvider {
    public readonly source: PresetSource = PresetSource.INTERNAL;

    public constructor(
        @Inject(FILE_SYSTEM_DRIVER_KEY)
        protected readonly driver: FileSystemDriver
    ) {
        super();
    }

    public list(): PresetProvider.Item[] {
        const fs = new FileSystem(PRESETS_DIR, this.driver);

        if(!fs.exists()) {
            return [];
        }

        return fs.readdir("").map((name) => {
            return {
                name,
                path: fs.path(name)
            };
        });
    }
}
