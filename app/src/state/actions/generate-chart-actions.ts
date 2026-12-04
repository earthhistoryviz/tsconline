import * as generalActions from "./general-actions";
import { displayServerError } from "./util-actions";
import { state } from "../state";
import { action, runInAction, toJS, when } from "mobx";
import { fetcher } from "../../util";
import {
  ChartRequest,
  ColumnInfo,
  assertChartProgressUpdate,
  isCompleteProgress,
  isErrorProgress,
  isTempDatapack,
  DatapackConfigForChartRequest,
  MCPLinkParams,
  assertCachedChartResponseInfo
} from "@tsconline/shared";
import { jsonToXml } from "../parse-settings";
import { NavigateFunction } from "react-router";
import { ErrorCodes, ErrorMessages } from "../../util/error-codes";
import { ChartSettings, ChartTabState, DatapackFetchParams } from "../../types";
import { cloneDeep } from "lodash";
import { getDatapackFromArray, purifyChartContent } from "../non-action-util";
import { defaultChartZoomSettings, defaultTimeSettings } from "../../constants";
import { fetchUserHistoryMetadata } from "./user-actions";
import { backendUrl } from "../../util/constant";

export const handlePopupResponse = action(
  "handlePopupResponse",
  (
    response: boolean,
    navigate: NavigateFunction,
    options: {
      from?: string;
    }
  ) => {
    if (response) applyDatapackTimeSettings(undefined, false);
    compileChartRequest(navigate, options);
  }
);

type UnitValues = {
  topStageAge?: number;
  baseStageAge?: number;
  unitsPerMY?: number;
};

function applyDatapackTimeSettings(unit?: string, fallbackToDefaults = true) {
  const timeSettingsUnits = Object.keys(state.settings.timeSettings);
  const targetUnits = unit ? (timeSettingsUnits.includes(unit) ? [unit] : []) : timeSettingsUnits;
  const unitMap = new Map<string, UnitValues>();

  for (const targetUnit of targetUnits) {
    unitMap.set(targetUnit, {});
  }

  for (const datapack of state.config.datapacks) {
    const pack = getDatapackFromArray(datapack, state.datapacks);
    if (!pack) continue;
    const entry = unitMap.get(pack.ageUnits);
    if (!entry) continue;

    if (
      typeof pack.topAge === "number" &&
      Number.isFinite(pack.topAge) &&
      typeof pack.baseAge === "number" &&
      Number.isFinite(pack.baseAge)
    ) {
      entry.topStageAge = entry.topStageAge === undefined ? pack.topAge : Math.min(entry.topStageAge, pack.topAge);
      entry.baseStageAge = entry.baseStageAge === undefined ? pack.baseAge : Math.max(entry.baseStageAge, pack.baseAge);
    }

    if (typeof pack.verticalScale === "number" && Number.isFinite(pack.verticalScale) && pack.verticalScale > 0) {
      entry.unitsPerMY =
        entry.unitsPerMY === undefined ? pack.verticalScale : Math.max(entry.unitsPerMY, pack.verticalScale);
    }
  }

  if (fallbackToDefaults) {
    for (const entry of unitMap.values()) {
      if (entry.topStageAge === undefined || entry.baseStageAge === undefined) {
        entry.topStageAge = defaultTimeSettings.topStageAge;
        entry.baseStageAge = defaultTimeSettings.baseStageAge;
      }
      if (entry.unitsPerMY === undefined) {
        entry.unitsPerMY = defaultTimeSettings.unitsPerMY;
      }
    }
  }

  // apply the combined values to the settings
  for (const [unitKey, values] of unitMap) {
    if (values.topStageAge !== undefined && values.baseStageAge !== undefined) {
      generalActions.setBaseStageAge(values.baseStageAge, unitKey);
      generalActions.setTopStageAge(values.topStageAge, unitKey);
    }
    if (values.unitsPerMY !== undefined) {
      generalActions.setUnitsPerMY(values.unitsPerMY, unitKey);
    }
  }
}

export const resetDatapackTimeSettings = action("resetDatapackTimeSettings", (unit?: string) => {
  applyDatapackTimeSettings(unit, true);
});

export const setIsWaitingForInit = action("setIsWaitingForInit", (isWaitingForInit: boolean) => {
  state.isWaitingForInit = isWaitingForInit;
});

/**
 * Waits for app initialization (including default datapack loading) before processing
 * datapacks and initiating chart generation.
 */
export const generateChartAfterInit = action(
  "generateChartAfterInit",
  async (navigate: NavigateFunction, pathname: string) => {
    if (state.isInitializing) {
      setIsWaitingForInit(true);
      try {
        await when(() => !state.isInitializing);
      } finally {
        setIsWaitingForInit(false);
      }
    }
    await generalActions.processDatapackConfig(toJS(state.unsavedDatapackConfig));
    initiateChartGeneration(navigate, pathname);
  }
);

// Shows the user a popup before chart generation if there are age spans on the datapack
// only pops up if they are in the configure datapacks page, or not in the settings page
export const initiateChartGeneration = action(
  "initiateChartGeneration",
  (navigate: NavigateFunction, location: string) => {
    if (
      state.settings.datapackContainsSuggAge &&
      ((location === "/settings" && state.settingsTabs.selected === "datapacks") || location !== "/settings")
    ) {
      state.showSuggestedAgePopup = true;
    } else {
      compileChartRequest(navigate, {
        from: location
      });
    }
  }
);

export const setChartTab = action("setChartTab", (chartTab: typeof state.chartTab) => {
  state.chartTab = chartTab;
});

function areSettingsValidForGeneration(options?: { from?: string }) {
  if (!state.config.datapacks || !state.settingsTabs.columns || state.config.datapacks.length === 0) {
    generalActions.pushError(ErrorCodes.NO_DATAPACKS_SELECTED);
    return false;
  }
  generalActions.removeError(ErrorCodes.NO_DATAPACKS_SELECTED);
  // we don't allow customization of converted datapacks if the user is not logged in
  if (options?.from !== "/crossplot" && state.config.datapacks.some((dp) => isTempDatapack(dp))) {
    generalActions.pushError(ErrorCodes.LOGIN_TO_GENERATE_CUSTOM_CONVERTED_DATAPACK);
    return false;
  }
  generalActions.removeError(ErrorCodes.LOGIN_TO_GENERATE_CUSTOM_CONVERTED_DATAPACK);
  if (
    Object.keys(state.settings.timeSettings).some(
      (key) =>
        state.settings.timeSettings[key].baseStageAge <= state.settings.timeSettings[key].topStageAge ||
        isNaN(state.settings.timeSettings[key].topStageAge) ||
        isNaN(state.settings.timeSettings[key].baseStageAge)
    )
  ) {
    generalActions.pushError(ErrorCodes.IS_BAD_RANGE);
    return false;
  }
  generalActions.removeError(ErrorCodes.IS_BAD_RANGE);
  if (!state.settingsTabs.columns.children.some((column) => column.on)) {
    generalActions.pushError(ErrorCodes.NO_COLUMNS_SELECTED);
    return false;
  }
  generalActions.removeError(ErrorCodes.NO_COLUMNS_SELECTED);
  return true;
}

export const resetChartTabStateForGeneration = action("resetChartTabStateForGeneration", (oldval: ChartTabState) => {
  generalActions.setChartTabState(oldval, {
    madeChart: false,
    chartLoading: true,
    chartContent: "",
    unsafeChartContent: "",
    chartZoomSettings: cloneDeep(defaultChartZoomSettings),
    chartTimelineEnabled: false
  });
  runInAction(() => {
    oldval.matchesSettings = true;
  });
});

export const compileChartRequest = action(
  "compileChartRequest",
  async (
    navigate: NavigateFunction,
    options?: {
      from?: string;
    }
  ) => {
    // asserts column is not null
    if (!areSettingsValidForGeneration(options)) return;
    state.showSuggestedAgePopup = false;
    if (options && options.from === "/crossplot") {
      navigate("/chart-view?from=crossplot");
    } else {
      navigate("/chart-view");
    }
    //set the loading screen and make sure the chart isn't up
    savePreviousSettings();
    resetChartTabStateForGeneration(state.chartTab.state);
    generalActions.setTab(3);
    try {
      let chartRequest: ChartRequest | null = null;
      try {
        const chartSettingsCopy: ChartSettings = cloneDeep(state.settings);
        const columnCopy: ColumnInfo = cloneDeep(state.settingsTabs.columns!);
        const xmlSettings = jsonToXml(columnCopy, state.settingsTabs.columnHashMap, chartSettingsCopy);
        chartRequest = {
          settings: xmlSettings,
          datapacks: state.config.datapacks,
          useCache: state.useCache,
          isCrossPlot: false
        };
      } catch (e) {
        console.error(e);
        generalActions.pushError(ErrorCodes.INVALID_DATAPACK_CONFIG);
        return;
      }
      if (!chartRequest) {
        generalActions.pushError(ErrorCodes.INVALID_DATAPACK_CONFIG);
        return;
      }
      const response = await sendChartRequestToServer(chartRequest);
      generalActions.updateChartLoadingProgress(0, "Initializing");
      if (!response) {
        // error SHOULD already displayed
        return;
      }
      generalActions.setChartTabState(state.chartTab.state, {
        chartContent: response.chartContent,
        chartHash: response.hash,
        madeChart: true,
        unsafeChartContent: response.unsafeChartContent,
        chartTimelineEnabled: false
      });

      generalActions.removeAllErrors();
      if (state.isLoggedIn) fetchUserHistoryMetadata();
    } finally {
      generalActions.setChartTabState(state.chartTab.state, { chartLoading: false });
    }
  }
);

const savePreviousSettings = action("savePreviousSettings", () => {
  state.prevSettings = JSON.parse(JSON.stringify(state.settings));
  state.prevConfig = JSON.parse(JSON.stringify(state.config));
});

export const sendChartRequestToServer: (chartRequest: ChartRequest) => Promise<
  | {
      chartContent: string;
      unsafeChartContent: string;
      hash: string;
    }
  | undefined
> = action("sendChartRequestToServer", async (chartRequest: ChartRequest) => {
  return await new Promise((resolve) => {
    try {
      const ws = new WebSocket(`${backendUrl}/chart`);
      ws.onopen = () => {
        ws.send(JSON.stringify(chartRequest));
      };
      ws.onclose = (event) => {
        if (!event.wasClean) {
          console.error("WebSocket closed unexpectedly", event.code, event.reason);
          displayServerError(null, ErrorCodes.SERVER_RESPONSE_ERROR, ErrorMessages[ErrorCodes.SERVER_RESPONSE_ERROR]);
          resolve(undefined);
        }
      };
      ws.onerror = (error) => {
        console.error("WebSocket error:", error);
        displayServerError(null, ErrorCodes.SERVER_RESPONSE_ERROR, ErrorMessages[ErrorCodes.SERVER_RESPONSE_ERROR]);
        resolve(undefined);
      };
      ws.onmessage = async (event) => {
        const progress = JSON.parse(event.data);
        assertChartProgressUpdate(progress);
        if (isErrorProgress(progress)) {
          let errorCode = ErrorCodes.INTERNAL_ERROR;
          switch (progress.errorCode) {
            case 100:
              errorCode = ErrorCodes.SERVER_FILE_METADATA_ERROR;
              break;
            case 408:
              errorCode = ErrorCodes.SERVER_TIMEOUT;
              break;
            case 503:
              errorCode = ErrorCodes.SERVER_BUSY;
              break;
            case 1000:
              errorCode = ErrorCodes.INVALID_SETTINGS;
              break;
            case 1001:
              errorCode = ErrorCodes.NO_COLUMNS_SELECTED;
              break;
          }
          displayServerError(progress.error, errorCode, ErrorMessages[errorCode]);
          resolve(undefined);
          return;
        }
        generalActions.updateChartLoadingProgress(progress.percent, progress.stage);
        if (isCompleteProgress(progress)) {
          try {
            const content = await (await fetcher(progress.chartpath)).text();
            const sanitizedSVG = purifyChartContent(content);
            generalActions.pushSnackbar("Successfully generated chart", "success");
            resolve({
              chartContent: sanitizedSVG,
              unsafeChartContent: content,
              hash: progress.hash
            });
          } catch (e) {
            console.error("Failed while processing chart result", e);
            resolve(undefined);
          }
        }
      };
    } catch (e) {
      console.error(e);
      displayServerError(null, ErrorCodes.SERVER_RESPONSE_ERROR, ErrorMessages[ErrorCodes.SERVER_RESPONSE_ERROR]);
      resolve(undefined);
    }
  });
});

export const loadMcpChartLink = action("loadMCPChartLink", async (parsedState: MCPLinkParams) => {
  const datapacks = parsedState.datapacks;
  const chartHash = parsedState.chartHash;
  if (!datapacks || datapacks.length === 0) {
    throw new Error("No datapacks specified in MCP link");
  }
  console.log("parsedhash:", chartHash);
  // Fetch both public and user's private datapacks metadata
  await generalActions.fetchAllPublicDatapacksMetadata();
  while (state.isInitializing) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (state.isLoggedIn && state.skeletonStates.privateUserDatapacksLoading) {
    await generalActions.fetchUserDatapacksMetadata();
  }

  const controller = new AbortController();
  const datapackConfigs: DatapackConfigForChartRequest[] = [];

  for (const title of datapacks) {
    const metadata = state.datapackMetadata.find((dp) => dp.title === title);
    if (!metadata) {
      const datapackList = datapacks.join(", ");
      displayServerError(
        null,
        ErrorCodes.MCP_DATAPACK_ACCESS_DENIED,
        ErrorMessages[ErrorCodes.MCP_DATAPACK_ACCESS_DENIED].replace("{{datapacks}}", datapackList)
      );
      return;
    }

    // Build fetch params directly from metadata (uuid only exists for user/workshop types)
    const fetchParams: DatapackFetchParams = {
      title: metadata.title,
      type: metadata.type,
      isPublic: metadata.isPublic,
      ...((metadata.type === "user" || metadata.type === "workshop") && { uuid: metadata.uuid })
    } as DatapackFetchParams;

    const fetchedDatapack = await generalActions.fetchDatapack(fetchParams, { signal: controller.signal });
    if (!fetchedDatapack) {
      throw new Error(`Failed to fetch datapack: ${title}`);
    }

    generalActions.addDatapack(fetchedDatapack);

    // Build datapack config directly from metadata
    datapackConfigs.push({
      title: metadata.title,
      type: metadata.type,
      isPublic: metadata.isPublic,
      storedFileName: metadata.storedFileName,
      ...((metadata.type === "user" || metadata.type === "workshop") && { uuid: metadata.uuid })
    } as DatapackConfigForChartRequest);
  }

  const route = `/cached-chart/${chartHash}`;
  const response = await fetcher(route, {
    method: "GET",
    credentials: "include"
  });
  if (response.ok) {
    const cachedChartInfo = await response.json();
    assertCachedChartResponseInfo(cachedChartInfo);

    const fetchedSettings = await generalActions.fetchSettingsXML(cachedChartInfo.settingspath);

    if (state.isInitializing) {
      generalActions.pushSnackbar("Loading MCP Chart", "info");
      while (state.isInitializing) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }

    //fetch settings and apply datapack configs.
    if (fetchedSettings) {
      generalActions.applySettings(fetchedSettings);
      state.prevSettings = JSON.parse(JSON.stringify(state.settings));

      await generalActions.processDatapackConfig(datapackConfigs, { settings: fetchedSettings });
    } else {
      throw new Error("Failed to fetch settings XML for cached chart");
    }

    const content = await (await fetcher(cachedChartInfo.chartpath)).text();
    generalActions.setChartTabState(state.chartTab.state, {
      chartContent: purifyChartContent(content),
      chartHash: cachedChartInfo.hash,
      madeChart: true,
      matchesSettings: true,
      chartLoading: false
    });
  } else if (response.status === 404) {
    throw new Error("Failed to fetch chart from server");
    return;
  }
  //end function
});
