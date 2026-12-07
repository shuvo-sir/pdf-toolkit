const { withSettingsGradle } = require("expo/config-plugins");

const FOOJAY_REPOSITORY =
  'maven { url = uri("https://maven.foojay.io/repository/foojay-public/") }';

function findBlock(contents, name, startIndex = 0) {
  const match = new RegExp(`\\b${name}\\s*\\{`).exec(contents.slice(startIndex));
  if (!match) {
    return null;
  }

  const openBrace = startIndex + match.index + match[0].lastIndexOf("{");
  let depth = 1;
  for (let index = openBrace + 1; index < contents.length; index += 1) {
    if (contents[index] === "{") {
      depth += 1;
    } else if (contents[index] === "}") {
      depth -= 1;
      if (depth === 0) {
        return { openBrace, closeBrace: index };
      }
    }
  }

  throw new Error(`Unclosed ${name} block in settings.gradle`);
}

module.exports = function withFoojayRepository(config) {
  return withSettingsGradle(config, (config) => {
    const contents = config.modResults.contents;
    if (contents.includes(FOOJAY_REPOSITORY)) {
      return config;
    }

    const pluginManagement = findBlock(contents, "pluginManagement");
    if (!pluginManagement) {
      throw new Error("Could not find pluginManagement block in settings.gradle");
    }

    const pluginManagementContents = contents.slice(
      pluginManagement.openBrace + 1,
      pluginManagement.closeBrace,
    );
    const repositories = findBlock(pluginManagementContents, "repositories");

    if (!repositories) {
      const insertion = `\n  repositories {
    gradlePluginPortal()
    google()
    mavenCentral()
    ${FOOJAY_REPOSITORY}
  }
`;
      config.modResults.contents =
        contents.slice(0, pluginManagement.openBrace + 1) +
        insertion +
        contents.slice(pluginManagement.openBrace + 1);
      return config;
    }

    const closeBrace = pluginManagement.openBrace + 1 + repositories.closeBrace;
    const lineStart = contents.lastIndexOf("\n", closeBrace) + 1;
    const indentation = contents.slice(lineStart, closeBrace);
    config.modResults.contents =
      contents.slice(0, lineStart) +
      `${indentation}  ${FOOJAY_REPOSITORY}\n` +
      contents.slice(lineStart);

    return config;
  });
};
