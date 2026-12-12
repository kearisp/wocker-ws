import {describe, it, expect, beforeEach, jest} from "@jest/globals";
import {AppService, FILE_SYSTEM_DRIVER_KEY, WOCKER_DATA_DIR_KEY} from "@wocker/core";
import {Test} from "@wocker/testing";
import {vol} from "memfs";
import {PluginService} from "./PluginService";
import {PackageManager, RegistryService} from "../../package-manager";
import {WOCKER_DATA_DIR} from "../../../env";


describe("PluginService.install", (): void => {
    let versions: string[] = [];

    const pm = {
        install: jest.fn(async (_name: string, _version: string) => undefined),
        getPackages: jest.fn(async () => [])
    };

    const registryService = {
        getPackageInfo: jest.fn(async (name: string) => ({
            name,
            versions: Object.fromEntries(versions.map((version) => [version, {name, version}]))
        }))
    };

    beforeEach((): void => {
        vol.reset();
        versions = [];
        pm.install.mockClear();
    });

    const install = async (pluginName: string, version?: string) => {
        const context = await Test
            .createTestingModule({
                providers: [
                    PluginService,
                    PackageManager,
                    RegistryService
                ]
            })
            .overrideProvider(FILE_SYSTEM_DRIVER_KEY).useValue(vol)
            .overrideProvider(WOCKER_DATA_DIR_KEY).useValue(WOCKER_DATA_DIR)
            .overrideProvider(PackageManager).useValue(pm)
            .overrideProvider(RegistryService).useValue(registryService)
            .build();

        await context.get(PluginService).install(pluginName, version);

        return context.get(AppService);
    };

    it("installs a 0.x prerelease when the plugin has nothing else", async (): Promise<void> => {
        versions = ["0.0.0-stage", "0.0.1-alpha.0"];

        const appService = await install("kb");

        expect(pm.install).toHaveBeenCalledWith("@wocker/kb-plugin", "0.0.1-alpha.0");
        expect(appService.config.plugins).toEqual([{name: "@wocker/kb-plugin", env: "latest"}]);
    });

    it("installs a 0.x prerelease by its tag", async (): Promise<void> => {
        versions = ["0.0.1-alpha.0", "0.0.1-alpha.1"];

        await install("kb", "alpha");

        expect(pm.install).toHaveBeenCalledWith("@wocker/kb-plugin", "0.0.1-alpha.1");
    });

    it("prefers a release to a newer prerelease", async (): Promise<void> => {
        versions = ["0.0.1", "0.0.2-alpha.0"];

        await install("kb");

        expect(pm.install).toHaveBeenCalledWith("@wocker/kb-plugin", "0.0.1");
    });

    it("prefers 1.x to 0.x", async (): Promise<void> => {
        versions = ["0.9.0", "1.0.0"];

        await install("db");

        expect(pm.install).toHaveBeenCalledWith("@wocker/db-plugin", "1.0.0");
    });

    it("skips versions of an incompatible major", async (): Promise<void> => {
        versions = ["1.2.0", "2.0.0"];

        await install("db");

        expect(pm.install).toHaveBeenCalledWith("@wocker/db-plugin", "1.2.0");
    });

    it("installs the newest version of a range", async (): Promise<void> => {
        versions = ["1.1.0", "1.1.4", "1.2.0", "1.3.1"];

        await install("db", "1.1.x || 1.2.x");

        expect(pm.install).toHaveBeenCalledWith("@wocker/db-plugin", "1.2.0");
    });

    it("refuses when there is no compatible version", async (): Promise<void> => {
        versions = ["2.0.0"];

        await expect(install("db")).rejects.toThrow("No matching version found for @wocker/db-plugin@latest.");
        expect(pm.install).not.toHaveBeenCalled();
    });
});
