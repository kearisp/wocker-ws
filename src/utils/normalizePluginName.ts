export const normalizePluginName = (pluginName: string): string => {
    const [,
        prefix = "@wocker/",
        name,
        suffix = "-plugin"
    ] = /^(@wocker\/)?(\w+)(-plugin)?$/.exec(pluginName) || [];

    return `${prefix}${name}${suffix}`;
};
