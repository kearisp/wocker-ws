import {describe, it, expect, beforeAll, beforeEach} from "@jest/globals";
import {vol} from "memfs";
import {
    AsyncStorage,
    Container,
    ApplicationContext,
    ExternalPresetProvider,
    GithubPresetProvider,
    ProcessService,
    ProjectType,
    ProjectRepository,
    FILE_SYSTEM_DRIVER_KEY,
    WOCKER_DATA_DIR_KEY
} from "@wocker/core";
import DockerModule, {Fixtures} from "@wocker/docker-mock-module";
import {Test} from "@wocker/testing";
import {KeystoreModule} from "../../keystore";
import {PresetService, PresetRepository} from "../../preset";
import {InternalPresetProvider} from "../../preset/providers/InternalPresetProvider";
import {ProjectService} from "./ProjectService";
import {ROOT_DIR, WOCKER_DATA_DIR} from "../../../env";
import {CoreModule} from "../../core";


describe("ProjectService", (): void => {
    const fixtures = Fixtures.fromPath(`${ROOT_DIR}/fixtures`);
    const PROJECT_1_NAME = "project-1",
          PROJECT_1_PATH = `/home/wocker-test/projects/${PROJECT_1_NAME}`,
          PROJECT_2_NAME = "project-2",
          PROJECT_2_PATH = `/home/wocker-test/projects/${PROJECT_2_NAME}`,
          PROJECT_3_NAME = "project-3",
          PROJECT_3_PATH = `/home/wocker-test/projects/${PROJECT_3_NAME}`;

    let context: ApplicationContext;

    beforeAll((): void => {
        vol.reset();

        vol.fromJSON({
            [`projects/${PROJECT_1_NAME}/config.json`]: JSON.stringify({
                id: PROJECT_1_NAME,
                name: PROJECT_1_NAME,
                type: ProjectType.IMAGE,
                image: "node:latest"
            }),
            [`projects/${PROJECT_2_NAME}/config.json`]: JSON.stringify({
                id: PROJECT_2_NAME,
                name: PROJECT_2_NAME,
                type: ProjectType.DOCKERFILE,
                dockerfile: "./Dockerfile"
            }),
            [`projects/${PROJECT_3_NAME}/config.json`]: JSON.stringify({
                id: PROJECT_3_NAME,
                name: PROJECT_3_NAME,
                type: ProjectType.DOCKERFILE,
                dockerfile: "./Dockerfile"
            }),
            "wocker.config.json": JSON.stringify({
                projects: [
                    {
                        id: PROJECT_1_NAME,
                        name: PROJECT_1_NAME,
                        src: PROJECT_1_PATH
                    },
                    {
                        id: PROJECT_2_NAME,
                        name: PROJECT_2_NAME,
                        path: PROJECT_2_PATH
                    },
                    {
                        id: PROJECT_3_NAME,
                        name: PROJECT_3_NAME,
                        path: PROJECT_3_PATH
                    }
                ]
            })
        }, WOCKER_DATA_DIR);

        vol.fromJSON({
            [`${PROJECT_2_PATH}/Dockerfile`]: "FROM node:latest\n",
            [`${PROJECT_3_PATH}/Dockerfile`]: "FROM node:latest\n"
        });

        vol.mkdirSync(PROJECT_1_PATH, {
            recursive: true
        });
    });

    beforeEach(async (): Promise<void> => {
        context = await Test
            .createTestingModule({
                imports: [
                    CoreModule,
                    DockerModule.withFixtures(fixtures),
                    KeystoreModule
                ],
                providers: [
                    ProjectService,
                    ProjectRepository,
                    PresetService,
                    InternalPresetProvider,
                    GithubPresetProvider,
                    ExternalPresetProvider,
                    PresetRepository
                ],
                exports: [
                    ProjectRepository
                ]
            })
            .overrideProvider(FILE_SYSTEM_DRIVER_KEY).useValue(vol)
            .overrideProvider(WOCKER_DATA_DIR_KEY).useValue(WOCKER_DATA_DIR)
            .build();

        AsyncStorage.enterWith(context.get(Container));
    });

    it("should get project by name", async (): Promise<void> => {
        AsyncStorage.enterWith(context.get(Container));

        const projectService = context.get(ProjectService);

        const project1 = projectService.get(PROJECT_1_NAME);

        expect(project1).not.toBeNull();
        expect(project1.name).toBe(PROJECT_1_NAME);
        expect(project1.path).toBe(PROJECT_1_PATH);
        expect(project1.type).toBe(ProjectType.IMAGE);
    });

    it("should get project from dir", async (): Promise<void> => {
        AsyncStorage.enterWith(context.get(Container));

        const projectService = context.get(ProjectService),
              processService = context.get(ProcessService);

        processService.chdir(PROJECT_2_PATH);

        const project2 = projectService.get();

        expect(project2).not.toBeNull();
        expect(project2.name).toBe(PROJECT_2_NAME);
        expect(project2.path).toBe(PROJECT_2_PATH);
        expect(project2.type).toBe(ProjectType.DOCKERFILE);
    });

    it("should throw error when project not found", async (): Promise<void> => {
        AsyncStorage.enterWith(context.get(Container));

        const processService = context.get(ProcessService),
              projectService = context.get(ProjectService);

        vol.fromJSON({
            "/tmp/not-a-project-dir/file.txt": ""
        });

        processService.chdir("/tmp/not-a-project-dir");

        expect(() => projectService.get()).toThrow("Project not found");
    });
});
