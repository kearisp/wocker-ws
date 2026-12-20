import {describe, it, expect, beforeEach, jest} from "@jest/globals";
import FS from "fs";
import Path from "path";
import {resolveLinkedPackage} from "./resolveLinkedPackage";
import {ROOT_DIR} from "../env";


jest.mock("fs", () => ({
    __esModule: true,
    default: {
        realpathSync: jest.fn()
    }
}));

const realpathSyncMock = FS.realpathSync as unknown as jest.Mock<(path: string) => string>;

describe("resolveLinkedPackage", (): void => {
    beforeEach((): void => {
        realpathSyncMock.mockReset();
    });

    it("returns the source directory of a linked package", (): void => {
        realpathSyncMock.mockReturnValue("/repo/packages/yoctocolors");

        expect(resolveLinkedPackage("yoctocolors-cjs", ROOT_DIR)).toBe("/repo/packages/yoctocolors");
        expect(realpathSyncMock).toHaveBeenCalledWith(expect.stringContaining(Path.join("node_modules", "yoctocolors-cjs")));
    });

    it("ignores a package installed into node_modules", (): void => {
        realpathSyncMock.mockImplementation((path: string) => path);

        expect(resolveLinkedPackage("yoctocolors-cjs", ROOT_DIR)).toBeNull();
    });

    it("returns null for a package that can't be resolved", (): void => {
        expect(resolveLinkedPackage("@wocker/missing-plugin", ROOT_DIR)).toBeNull();
        expect(realpathSyncMock).not.toHaveBeenCalled();
    });
});
