import {describe, it, expect} from "@jest/globals";
import Path from "path";
import {resolveLinkedPackage} from "./resolveLinkedPackage";
import {ROOT_DIR} from "../env";


describe("resolveLinkedPackage", (): void => {
    it("returns the source directory of a workspace package", (): void => {
        expect(resolveLinkedPackage("@wocker/core", ROOT_DIR)).toBe(Path.resolve(ROOT_DIR, "../core"));
    });

    it("ignores a package installed into node_modules", (): void => {
        expect(resolveLinkedPackage("yoctocolors-cjs", ROOT_DIR)).toBeNull();
    });

    it("returns null for a package that can't be resolved", (): void => {
        expect(resolveLinkedPackage("@wocker/missing-plugin", ROOT_DIR)).toBeNull();
    });
});
