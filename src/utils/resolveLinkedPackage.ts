import FS from "fs";
import Path from "path";


export const resolveLinkedPackage = (name: string, fromDir: string): string | null => {
    let packageJsonPath: string;

    try {
        packageJsonPath = require.resolve(`${name}/package.json`, {
            paths: [fromDir]
        });
    }
    catch(err) {
        return null;
    }

    const packageDir = FS.realpathSync(Path.dirname(packageJsonPath));

    if(packageDir.split(Path.sep).includes("node_modules")) {
        return null;
    }

    return packageDir;
};
