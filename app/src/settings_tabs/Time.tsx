import { Box, CircularProgress, TextField, Typography } from "@mui/material";
import { observer } from "mobx-react-lite";
import { FormControl, InputLabel, Select, MenuItem } from "@mui/material";
import { CustomDivider, CustomTooltip } from "../components";
import { useContext, useState } from "react";
import { context } from "../state/index";
import "./Time.css";
import { useTranslation } from "react-i18next";
import { TSCButton } from "../components";
import { useNavigate, useLocation } from "react-router-dom";
import { AnimatedTabs } from "../components/TSCAnimatedTabs";

export const Time = observer(function Time() {
  const { state, actions } = useContext(context);
  const allUnits = Object.keys(state.settings.timeSettings).sort((a, b) => {
    // sort the units so that Ma is first
    if (a.toLowerCase() === "ma") {
      return -1;
    }
    if (b.toLowerCase() === "ma") {
      return 1;
    }
    return a.localeCompare(b);
  });
  const [units, setUnits] = useState<string>(allUnits[0]);

  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const isPreparingDatapacks =
    state.isInitializing || state.loadingDatapacks || state.isProcessingDatapacks || state.isWaitingForInit;
  const isGeneratingDisabled = state.loadingDatapacks || state.isProcessingDatapacks || state.isWaitingForInit;
  // check if processing, because timeSettings will be undefined while loading
  if (state.isProcessingDatapacks || state.isWaitingForInit || allUnits.length === 0) {
    return <Typography>{t("general-actions.loading")}</Typography>;
  }
  const currentUnit = state.settings.timeSettings[units] ? units : allUnits[0];
  if (currentUnit === null || currentUnit === undefined) {
    throw new Error("There must be a unit used in the config");
  }
  const disabled = currentUnit.toLowerCase() !== "ma";

  function checkAgeRange() {
    return state.settings.timeSettings[currentUnit].topStageAge > state.settings.timeSettings[currentUnit].baseStageAge;
  }
  return (
    <Box width="100%">
      <Box className="time-settings-header-and-settings">
        <Box className="time-unit-settings-header">
          <AnimatedTabs
            tabs={allUnits.map((unit) => ({
              id: unit,
              label: unit
            }))}
            onChange={(id) => {
              setUnits(id);
            }}
          />
        </Box>
        <Box className="time-settings-container">
          <Box className="time-settings-age-container">
            <Typography className="IntervalLabel">{t("settings.time.interval.top")}</Typography>
            <CustomDivider className="time-form-divider" />
            <FormControl className="FormControlIntervals" size="small" error={checkAgeRange()}>
              {!disabled && (
                <>
                  <InputLabel id="top-age-selector-label" className="SelectLabel">
                    {t("settings.time.interval.top-name")}
                  </InputLabel>
                  <Select
                    className="SelectTop"
                    inputProps={{ id: "top-age-selector" }}
                    name="top-age-stage-name"
                    MenuProps={{ sx: { maxHeight: "400px" } }}
                    label="Top Age/Stage Name"
                    disabled={disabled}
                    value={state.settings.timeSettings[currentUnit].topStageKey}
                    onChange={(event) => {
                      const age = state.geologicalTopStageAges.find((item) => item.key === event.target.value);
                      if (!age) return;
                      actions.setTopStageAge(age.value, currentUnit);
                    }}>
                    {state.geologicalTopStageAges.map((item) => (
                      <MenuItem key={item.key} value={item.key}>
                        {item.key} ({item.value} Ma)
                      </MenuItem>
                    ))}
                  </Select>
                </>
              )}
              <TextField
                size="small"
                className="UnitTextField"
                label={`${currentUnit}`}
                type="number"
                name="vertical-scale-text-field"
                value={
                  isNaN(state.settings.timeSettings[currentUnit].topStageAge)
                    ? ""
                    : state.settings.timeSettings[currentUnit].topStageAge
                }
                onChange={(event) => {
                  actions.setTopStageAge(parseFloat(event.target.value), currentUnit);
                }}
                error={checkAgeRange()}
                helperText={checkAgeRange() ? t("settings.time.interval.helper-text") : ""}
                FormHelperTextProps={{ style: { fontSize: "13px" } }}
              />
            </FormControl>
          </Box>
          <Box className="time-settings-age-container">
            <Typography className="IntervalLabel">{t("settings.time.interval.base")}</Typography>
            <CustomDivider className="time-form-divider" />
            <FormControl className="FormControlIntervals" size="small" error={checkAgeRange()}>
              {!disabled && (
                <>
                  <InputLabel id="base-age-selector-label" className="SelectLabel">
                    {t("settings.time.interval.base-name")}
                  </InputLabel>
                  <Select
                    className="SelectBase"
                    inputProps={{ id: "base-age-selector" }}
                    disabled={disabled}
                    name="base-age-stage-name"
                    label="Base Age/Stage Name"
                    value={state.settings.timeSettings[currentUnit].baseStageKey}
                    MenuProps={{ sx: { maxHeight: "400px" } }}
                    onChange={(event) => {
                      const age = state.geologicalBaseStageAges.find((item) => item.key === event.target.value);
                      if (!age) return;
                      actions.setBaseStageAge(age.value, currentUnit);
                    }}>
                    {state.geologicalBaseStageAges
                      .filter((item) => item.value >= state.settings.timeSettings[currentUnit].topStageAge)
                      .map((item) => (
                        <MenuItem key={item.key} value={item.key}>
                          {item.key} ({item.value} Ma)
                        </MenuItem>
                      ))}
                  </Select>
                </>
              )}
              <TextField
                size="small"
                className="UnitTextField"
                label={`${currentUnit}`}
                type="number"
                name="vertical-scale-text-field"
                value={
                  isNaN(state.settings.timeSettings[currentUnit].baseStageAge)
                    ? ""
                    : state.settings.timeSettings[currentUnit].baseStageAge
                }
                onChange={(event) => {
                  actions.setBaseStageAge(parseFloat(event.target.value), currentUnit);
                }}
                error={checkAgeRange()}
                helperText={checkAgeRange() ? t("settings.time.interval.helper-text") : ""}
                FormHelperTextProps={{ style: { fontSize: "13px" } }}
              />
            </FormControl>
          </Box>
          <TextField
            className="VerticalScale"
            label={`${t("settings.time.interval.vertical-scale")} ${currentUnit}):`}
            type="number"
            size="small"
            name="vertical-scale-text-field"
            value={
              isNaN(state.settings.timeSettings[currentUnit].unitsPerMY)
                ? ""
                : state.settings.timeSettings[currentUnit].unitsPerMY
            }
            onChange={(event) => actions.setUnitsPerMY(parseFloat(event.target.value), currentUnit)}
          />
          <div className="generate-button-container">
            <TSCButton
              buttonType="primary"
              className="reset-datapack-range-button"
              onClick={() => actions.resetDatapackTimeSettings(currentUnit)}>
              {t("settings.time.interval.reset-range-and-scale")}
            </TSCButton>
            <CustomTooltip title={isPreparingDatapacks ? t("loading.loading-datapacks") : ""}>
              <span style={{ display: "inline-flex" }}>
                <TSCButton
                  buttonType="gradient"
                  className="generate-button"
                  disabled={isGeneratingDisabled}
                  startIcon={isPreparingDatapacks ? <CircularProgress size={16} color="inherit" /> : undefined}
                  onClick={async () => {
                    await actions.generateChartAfterInit(navigate, location.pathname);
                  }}>
                  {t("button.generate")}
                </TSCButton>
              </span>
            </CustomTooltip>
          </div>
        </Box>
      </Box>
    </Box>
  );
});
