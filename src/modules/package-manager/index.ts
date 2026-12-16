import {Module} from "@wocker/core";
import {CoreModule} from "../core";
import {NpmProvider} from "./providers/NpmProvider";
import {PnpmProvider} from "./providers/PnpmProvider";
import {YarnProvider} from "./providers/YarnProvider";
import {PackageManager} from "./service/PackageManager";
import {RegistryService} from "./service/RegistryService";


@Module({
    imports: [
        CoreModule
    ],
    providers: [
        NpmProvider,
        PnpmProvider,
        YarnProvider,
        PackageManager,
        RegistryService
    ],
    exports: [
        PackageManager,
        RegistryService
    ]
})
export class PackageManagerModule {}

export {
    PackageManager,
    RegistryService
};
