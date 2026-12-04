import { observer } from "mobx-react-lite";
import { Route, Routes, useNavigate, useLocation } from "react-router-dom";
import { NavBar } from "./NavBar";
import { Home } from "./Home";
import { Settings } from "./Settings";
import { ChartTab } from "./Chart";
import { ChartPreview } from "./ChartPreview";
import { Help } from "./Help";
import { ThemeProvider, StyledEngineProvider } from "@mui/material/styles";
import { ddeDarkTheme, ddeLightTheme, originalDarkTheme, originalLightTheme } from "./theme";
import { useContext, useEffect, useState } from "react";
import { context } from "./state";
import { About } from "./About";
import { Login } from "./Login";
import { SignUp } from "./SignUp";
import { Datapacks } from "./settings_tabs/Datapack";
import { ForgotPassword } from "./ForgotPassword";
import { AccountVerify } from "./AccountVerify";
import { AccountRecovery } from "./AccountRecovery";
import { TSCYesNoPopup, TSCError, TSCSnackbar } from "./components";
import { CssBaseline } from "@mui/material";
import "./App.css";
import { DatapackProfile } from "./DatapackProfile";
import { Profile } from "./account_settings/Profile";
import { Admin } from "./admin/Admin";
import { GenerateExternalChart } from "./GenerateExternalChart";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { reaction, toJS } from "mobx";
import { useTranslation } from "react-i18next";
import { TSCDialogLoader } from "./components/TSCDialogLoader";
import { Presets } from "./Presets";
import { Workshops } from "./Workshops";
import WorkshopDetails from "./WorkshopDetails";
import Joyride, { CallBackProps, ACTIONS, ORIGIN, EVENTS } from "react-joyride";
import { enDpTour, zhDpTour, enQsg, zhQsg, enSetTour, zhSetTour, enWorkshopTour, zhWorkshopTour } from "./tours";
import i18n from "../i18n";
import { WORKSHOP_TOUR_DEMO_ID } from "./workshop-tour-demo";
import { CrossPlotChart } from "./crossplot/CrossPlotChart";
import { isDDEServer } from "./constants";
import { PreviousLocationProvider } from "./providers/PreviousLocationProvider";
import { ReportBug } from "./ReportBug";
import { McpHome } from "./McpHome";
import { fetcher } from "./util";
import { extractCurrentChartState } from "./util/chart-state-extractor";
import { MCPChartSyncServerMessage, MCPChartSyncClientMessage } from "@tsconline/shared";

export default observer(function App() {
  const { state, actions } = useContext(context);
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const [qsgStepIndex, setQsgStepIndex] = useState(0);
  const [datapackStepIndex, setDatapackStepIndex] = useState(0);
  const [settingsStepIndex, setSettingsStepIndex] = useState(0);
  const [workshopStepIndex, setWorkshopStepIndex] = useState(0);
  const darkTheme = isDDEServer ? ddeDarkTheme : originalDarkTheme;
  const lightTheme = isDDEServer ? ddeLightTheme : originalLightTheme;
  const theme = state.user.settings.darkMode ? darkTheme : lightTheme;
  const backgroundColor = theme.palette.backgroundColor.main;
  document.documentElement.style.backgroundColor = backgroundColor;
  document.body.style.backgroundColor = backgroundColor;
  // listen for changes in preferred color scheme
  useEffect(() => {
    const cleanup = actions.listenForSystemDarkMode();
    return () => {
      cleanup();
    };
  }, []);

  useEffect(() => {
    const channel = new BroadcastChannel("tsconline-chart");
    const sendSnapshot = (snapObj: object) => {
      try {
        const payload = JSON.stringify(snapObj);
        channel.postMessage({ type: "snapshot", payload });
        // write to localStorage as a storage-event fallback (add ts to force change)
        localStorage.setItem("chartPreview", payload);
        localStorage.setItem("chartPreview_ts", String(Date.now()));
      } catch (err) {
        console.error("broadcast snapshot failed", err);
      }
    };

    // send initial snapshot
    reaction(
      () => toJS(state.chartTab.state),
      (snap) => {
        sendSnapshot(snap);
      },
      { delay: 50 } // debounce small bursts
    );

    // listen for explicit requests from preview windows
    channel.onmessage = (ev) => {
      try {
        const msg = ev.data;
        if (msg?.type === "request") {
          sendSnapshot(state.chartTab.state);
        }
      } catch (e) {
        /* ignore */
      }
    };

    return () => {
      channel.close();
    };
  }, [state.chartTab.state]);

  useEffect(() => {
    const sessionId = state.user.geogptSessionId;
    if (!state.isLoggedIn || !sessionId) return;

    // Only sync chart state if co-work is enabled
    if (!state.user.settings.geogptTscOnlineCoWork) return;

    const wsBase = import.meta.env.DEV
      ? "ws://localhost:3000"
      : `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}`;
    const ws = new WebSocket(`${wsBase}/mcp/chart-state-sync`);
    let activeGeoGPTRequestId: string | undefined;

    ws.onopen = () => {
      const registerMessage: MCPChartSyncClientMessage = { type: "register", sessionId };
      ws.send(JSON.stringify(registerMessage));
    };

    ws.onmessage = async (event) => {
      let payload: unknown;
      try {
        payload = JSON.parse(event.data);
      } catch {
        return;
      }

      const message = payload as MCPChartSyncServerMessage;
      if (message.type === "request-chart-state" && typeof message.requestId === "string") {
        try {
          const userChartState = extractCurrentChartState(state);
          const res = await fetcher("/mcp/update-chart-state", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ sessionId, userChartState })
          });

          const responseMessage: MCPChartSyncClientMessage = {
            type: "chart-state-response",
            requestId: message.requestId,
            ok: res.ok,
            ...(res.ok ? {} : { error: `Failed to update chart state (${res.status})` })
          };
          ws.send(JSON.stringify(responseMessage));
        } catch (error) {
          const responseMessage: MCPChartSyncClientMessage = {
            type: "chart-state-response",
            requestId: message.requestId,
            ok: false,
            error: error instanceof Error ? error.message : "Unknown error"
          };
          ws.send(JSON.stringify(responseMessage));
        }
        return;
      }

      if (message.type === "apply-chart-state") {
        activeGeoGPTRequestId = message.requestId;
        actions.applyMcpChartState(message.chartState);
        return;
      }

      if (message.type === "geogpt-chart-update-start") {
        activeGeoGPTRequestId = message.requestId;
        actions.resetChartTabStateForGeneration(state.chartTab.state);
        actions.updateChartLoadingProgress(0, "GeoGPT is generating chart");
        actions.pushSnackbar("GeoGPT is updating your chart in the background", "info");
        return;
      }

      if (!activeGeoGPTRequestId || message.requestId !== activeGeoGPTRequestId) {
        return;
      }

      if (message.type === "geogpt-chart-update-progress") {
        actions.updateChartLoadingProgress(message.percent, message.stage);
        return;
      }

      if (message.type === "geogpt-chart-update-complete") {
        try {
          await actions.loadMcpChartLink(message.mcpLinkParams);
          actions.pushSnackbar("GeoGPT chart loaded", "success");
        } catch (error) {
          actions.pushSnackbar(
            error instanceof Error ? error.message : "Failed to load GeoGPT chart into TSCOnline",
            "warning"
          );
          actions.setChartTabState(state.chartTab.state, { chartLoading: false });
        } finally {
          activeGeoGPTRequestId = undefined;
        }
        return;
      }

      if (message.type === "geogpt-chart-update-error") {
        actions.pushSnackbar(message.error, "warning");
        actions.setChartTabState(state.chartTab.state, { chartLoading: false });
        activeGeoGPTRequestId = undefined;
      }
    };

    return () => {
      ws.close();
    };
  }, [state.isLoggedIn, state.user.geogptSessionId, state.user.settings.geogptTscOnlineCoWork]);

  const getQsg = () => {
    switch (i18n.language) {
      case "en":
        return enQsg;
      case "zh":
        return zhQsg;
      default:
        return enQsg;
    }
  };
  const getDatapackTour = () => {
    switch (i18n.language) {
      case "en":
        return enDpTour;
      case "zh":
        return zhDpTour;
      default:
        return enDpTour;
    }
  };
  const getSettingsTour = () => {
    switch (i18n.language) {
      case "en":
        return enSetTour;
      case "zh":
        return zhSetTour;
      default:
        return enSetTour;
    }
  };
  const getWorkshopTour = () => {
    switch (i18n.language) {
      case "en":
        return enWorkshopTour;
      case "zh":
        return zhWorkshopTour;
      default:
        return enWorkshopTour;
    }
  };
  const handleTourCallback = (
    data: CallBackProps,
    tourName: string,
    setIndexFunction: React.Dispatch<React.SetStateAction<number>>
  ) => {
    const { status, action, origin, index, type } = data;
    const finishedStatuses: string[] = ["finished", "skipped"];
    if (finishedStatuses.includes(status) || (action === ACTIONS.CLOSE && origin === ORIGIN.OVERLAY)) {
      if (tourName === "workshops") {
        navigate("/workshops");
      }
      actions.setTourOpen(false, tourName);
      setIndexFunction(0);
    } else if (tourName === "workshops" && type === EVENTS.STEP_AFTER && index === 1 && action === ACTIONS.NEXT) {
      navigate(`/workshops/${WORKSHOP_TOUR_DEMO_ID}`);
      setIndexFunction(index + 1);
    } else if (tourName === "workshops" && type === EVENTS.STEP_AFTER && index === 2 && action === ACTIONS.PREV) {
      navigate("/workshops");
      setIndexFunction(index - 1);
    } else if (type === EVENTS.STEP_AFTER || type === EVENTS.TARGET_NOT_FOUND) {
      setIndexFunction(index + (action === ACTIONS.PREV ? -1 : 1));
    }
  };

  // on theme change, update the background color
  const checkUnsavedChanges = () => {
    const isOnDatapacksTab = location.pathname === "/settings" && state.settingsTabs.selected === "datapacks";
    const isOnDatapackPath = location.pathname === "/datapacks";
    const hasUnsavedChanges = JSON.stringify(state.config.datapacks) !== JSON.stringify(state.unsavedDatapackConfig);
    if (state.isProcessingDatapacks || state.isInitializing) {
      return false;
    }
    if (hasUnsavedChanges && !(isOnDatapackPath || isOnDatapacksTab)) {
      return true;
    }
    return false;
  };
  // triggered in two cases, if the user switches away from the datapacks page/tab while fetching datapacks or if fetching datapacks on the presets page
  const checkLoadingDatapacks = () => {
    const isOnDatapacksTab = location.pathname === "/settings" && state.settingsTabs.selected === "datapacks";
    const isOnDatapackPath = location.pathname === "/datapacks";
    if (state.loadingDatapacks && !(isOnDatapackPath || isOnDatapacksTab)) return true;
    return false;
  };
  // Get query string after route if one exists
  const params = new URLSearchParams(location.search);

  return (
    <StyledEngineProvider injectFirst>
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        <ThemeProvider theme={theme}>
          <PreviousLocationProvider>
            <CssBaseline />
            {location.pathname != "/verify" &&
              location.pathname != "/chart/preview" &&
              location.pathname != "/mcp_home" &&
              !(location.pathname === "/login" && params.has("mcp_session")) &&
              location.pathname != "/verify" &&
              location.pathname != "/chart-view/preview" && <NavBar />}
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/chart-view" element={<ChartTab />} />
              <Route path="/chart-view/preview" element={<ChartPreview />} />
              <Route path="/help/*" element={<Help />} />
              <Route path="/about" element={<About />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<SignUp />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/verify" element={<AccountVerify />} />
              <Route path="/account-recovery" element={<AccountRecovery />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/datapack/:id" element={<DatapackProfile />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="/datapacks" element={<Datapacks />} />
              <Route path="/presets-view" element={<Presets />} />
              <Route path="/workshops" element={<Workshops />} />
              <Route path="/generate-external-chart" element={<GenerateExternalChart />} />
              <Route path="/workshops/:id" element={<WorkshopDetails />} />
              <Route path="/crossplot" element={<CrossPlotChart />} />
              <Route path="/report-bug" element={<ReportBug />} />
              <Route path="/mcp_home" element={<McpHome />} />
            </Routes>
            {Array.from(state.errors.errorAlerts.entries())
              .reverse()
              .map(([context, error], index) => (
                <TSCError
                  key={context}
                  errorContext={context}
                  message={error.errorText}
                  index={index}
                  count={error.errorCount}
                />
              ))}
            <TSCYesNoPopup
              open={state.showSuggestedAgePopup}
              title={t("dialogs.default-age.title")}
              onYes={() => actions.handlePopupResponse(true, navigate, { from: location.pathname })}
              onNo={() => actions.handlePopupResponse(false, navigate, { from: location.pathname })}
              onClose={() => actions.compileChartRequest(navigate, { from: location.pathname })}
            />
            <TSCDialogLoader
              open={state.isProcessingDatapacks || state.isWaitingForInit}
              headerText={t("loading.loading-datapacks")}
              subHeaderText={t("loading.time")}
            />
            <TSCDialogLoader open={checkLoadingDatapacks()} headerText={t("loading.fetching-datapacks")} />
            <TSCYesNoPopup
              open={checkUnsavedChanges() && !checkLoadingDatapacks()}
              title={t("dialogs.confirm-datapack-change.title")}
              message={t("dialogs.confirm-datapack-change.message")}
              onNo={async () => {
                actions.setUnsavedDatapackConfig(state.config.datapacks);
              }}
              onYes={async () => {
                await actions.processDatapackConfig(toJS(state.unsavedDatapackConfig));
              }}
              onClose={async () => {
                actions.setUnsavedDatapackConfig(state.config.datapacks);
              }}
              customNo={t("dialogs.confirm-datapack-change.no")}
              customYes={t("dialogs.confirm-datapack-change.yes")}
            />
            {state.snackbars.map((info, index) => (
              <TSCSnackbar
                key={info.snackbarText}
                text={info.snackbarText}
                count={info.snackbarCount}
                index={index}
                severity={info.severity}
              />
            ))}
            <Joyride
              continuous
              run={state.guides.isQSGOpen}
              steps={getQsg()}
              callback={(data) => handleTourCallback(data, "qsg", setQsgStepIndex)}
              locale={{
                skip: t("tours.quit"),
                last: t("tours.finish"),
                back: t("tours.back"),
                nextLabelWithProgress: `${i18n.t("tours.next")} (${qsgStepIndex + 1} / ${getQsg().length})`
              }}
              stepIndex={qsgStepIndex}
              showProgress
              styles={{
                options: {
                  zIndex: 10000,
                  primaryColor: theme.palette.button.main,
                  backgroundColor: theme.palette.secondaryBackground.main,
                  arrowColor: theme.palette.secondaryBackground.main,
                  textColor: theme.palette.text.primary
                }
              }}
            />
            <Joyride
              continuous
              run={state.guides.isDatapacksTourOpen}
              steps={getDatapackTour()}
              stepIndex={datapackStepIndex}
              disableScrolling
              callback={(data) => handleTourCallback(data, "datapacks", setDatapackStepIndex)}
              locale={{
                skip: t("tours.quit"),
                last: t("tours.finish"),
                next: t("tours.next"),
                back: t("tours.back"),
                nextLabelWithProgress: `${i18n.t("tours.next")} (${datapackStepIndex + 1} / ${getDatapackTour().length})`
              }}
              showProgress
              styles={{
                options: {
                  zIndex: 200,
                  primaryColor: theme.palette.button.main,
                  backgroundColor: theme.palette.secondaryBackground.main,
                  arrowColor: theme.palette.secondaryBackground.main,
                  textColor: theme.palette.text.primary
                }
              }}
            />
            <Joyride
              continuous
              run={state.guides.isSettingsTourOpen}
              steps={getSettingsTour()}
              stepIndex={settingsStepIndex}
              callback={(data) => handleTourCallback(data, "settings", setSettingsStepIndex)}
              locale={{
                skip: t("tours.quit"),
                last: t("tours.finish"),
                next: t("tours.next"),
                back: t("tours.back"),
                nextLabelWithProgress: `${i18n.t("tours.next")} (${settingsStepIndex + 1} / ${getSettingsTour().length})`
              }}
              showProgress
              styles={{
                options: {
                  zIndex: 200,
                  primaryColor: theme.palette.button.main,
                  backgroundColor: theme.palette.secondaryBackground.main,
                  arrowColor: theme.palette.secondaryBackground.main,
                  textColor: theme.palette.text.primary
                }
              }}
            />
            <Joyride
              continuous
              run={state.guides.isWorkshopsTourOpen}
              steps={getWorkshopTour()}
              stepIndex={workshopStepIndex}
              callback={(data) => handleTourCallback(data, "workshops", setWorkshopStepIndex)}
              locale={{
                skip: t("tours.quit"),
                last: t("tours.finish"),
                next: t("tours.next"),
                back: t("tours.back"),
                nextLabelWithProgress: `${i18n.t("tours.next")} (${workshopStepIndex + 1} / ${getWorkshopTour().length})`
              }}
              showProgress
              styles={{
                options: {
                  zIndex: 200,
                  primaryColor: theme.palette.button.main,
                  backgroundColor: theme.palette.secondaryBackground.main,
                  arrowColor: theme.palette.secondaryBackground.main,
                  textColor: theme.palette.text.primary
                }
              }}
            />
          </PreviousLocationProvider>
        </ThemeProvider>
      </LocalizationProvider>
    </StyledEngineProvider>
  );
});
