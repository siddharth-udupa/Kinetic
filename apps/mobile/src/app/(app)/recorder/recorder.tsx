import { Ionicons } from "@expo/vector-icons";
import { type TileProviderId, tileProviders } from "@repo/maps";
import {
	formatDurationShort,
	metersToDistance,
	metersToElevation,
	mpsToSpeed,
} from "@repo/units";
import type { ActivityTypes } from "@repo/types";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
	Alert,
	Modal,
	ScrollView,
	Text,
	TouchableOpacity,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MapView from "@/components/map/Map";
import MapStyleSchemeToggle from "@/components/map/MapStyleSchemeToggle";
import ActivityTypeModal from "@/components/ui/recorder/ActivityTypeModal";
import BottomControlPanel from "@/components/ui/recorder/BottomControlPanel";
import FloatingMapControls from "@/components/ui/recorder/FloatingMapControls";
import FullScreenMetrics, {
	type MetricsBarRect,
} from "@/components/ui/recorder/FullScreenMetrics";
import LiveMetricsCard from "@/components/ui/recorder/LiveMetricsCard";
import RouteSelectionModal from "@/components/ui/recorder/RouteSelectionModal";
import { ThemeStatusBar } from "@/components/ui/shell/ThemeStatusBar";
import { useActivityRecorder } from "@/hooks/useActivityRecorder";
import { useStablePace } from "@/hooks/useStablePace";
import { useTheme } from "@/hooks/useTheme";
import { useMapProvider } from "@/hooks/useMapProvider";
import { DEFAULT_PREFERENCES, usePreferences } from "@/lib/preferencesStore";
import { computeElevationGainMeters } from "@/lib/recorderStats";

export default function RecorderScreen() {
	const router = useRouter();
	const insets = useSafeAreaInsets();
	const { colors } = useTheme();

	const [activityType, setActivityType] = useState<ActivityTypes>("run");
	const { providerId, selectProvider } = useMapProvider();
	const [isLayerPickerOpen, setIsLayerPickerOpen] = useState(false);
	const [isActivityTypeModalOpen, setIsActivityTypeModalOpen] = useState(false);
	const [isAddRouteModalOpen, setIsAddRouteModalOpen] = useState(false);
	const [selectedRoute, setSelectedRoute] = useState<string | null>(null);
	const [recenterTrigger, setRecenterTrigger] = useState(0);
	const [isMetricsExpanded, setIsMetricsExpanded] = useState(false);
	const [metricsOrigin, setMetricsOrigin] = useState<MetricsBarRect | null>(null);

	const { preferences } = usePreferences();
	const distanceUnit = preferences?.distanceUnit ?? DEFAULT_PREFERENCES.distanceUnit;
	const elevationUnit = preferences?.elevationUnit ?? DEFAULT_PREFERENCES.elevationUnit;
	const paceUnit = preferences?.paceUnit ?? DEFAULT_PREFERENCES.paceUnit;
	const speedUnit = preferences?.speedUnit ?? DEFAULT_PREFERENCES.speedUnit;

	const recorderType = activityType === "ride" ? "ride" : "run";
	// A foreground service keeps tracking alive while the app is off-screen.
	const {
		status,
		locationStatus,
		currentPoint,
		points,
		distanceMeters,
		elapsedSeconds,
		currentSpeedMps,
		isBackgroundActive,
		errorMsg,
		startRecording,
		pauseRecording,
		resumeRecording,
		finishRecordingSession,
		requestLocationPermissions,
	} = useActivityRecorder(recorderType);

	const handleGoBack = () => {
		if (router.canGoBack()) {
			router.back();
		} else {
			router.replace("/(app)/dashboard" as any);
		}
	};

	const handleFinish = async () => {
		await finishRecordingSession();
		router.push("/(app)/recorder/save" as any);
	};

	const handleRecenterLocation = () => {
		if (currentPoint) {
			setRecenterTrigger((prev) => prev + 1);
		} else {
			requestLocationPermissions();
		}
	};

	const formattedDistance = metersToDistance(distanceMeters, distanceUnit).toFixed(2);
	const formattedTime = formatDurationShort(elapsedSeconds);
	// Sampled every few seconds: the second-by-second average flickers as the
	// clock and the GPS fixes land at different rates.
	const paceValue = useStablePace(
		elapsedSeconds,
		distanceMeters,
		paceUnit,
		status === "recording" || status === "paused",
	);
	const formattedSpeed = mpsToSpeed(currentSpeedMps, speedUnit).toFixed(1);

	const distanceUnitLabel = distanceUnit === "imperial" ? "mi" : "km";
	const elevationUnitLabel = elevationUnit === "feet" ? "ft" : "m";
	const paceUnitLabel = paceUnit === "min/mi" ? "/mi" : "/km";

	// Altitude only arrives with GPS fixes, so the grade updates with the track
	// rather than the one-second timer.
	const elevationGainMeters = useMemo(() => computeElevationGainMeters(points), [points]);
	const formattedElevation = String(metersToElevation(elevationGainMeters, elevationUnit));

	const isPaceMode = activityType !== "ride";
	const secondaryValue = isPaceMode ? paceValue : formattedSpeed;
	const secondaryLabel = isPaceMode ? `Avg pace ${paceUnitLabel}` : `Speed ${speedUnit}`;

	const canExpandMetrics = status === "recording" || status === "paused";

	// A finished or discarded session must not leave the full-screen sheet open
	// over the save screen.
	useEffect(() => {
		if (!canExpandMetrics) setIsMetricsExpanded(false);
	}, [canExpandMetrics]);

	return (
		<View className="flex-1 bg-ink relative">
			<ThemeStatusBar translucent backgroundColor="transparent" />

			<View className="absolute inset-0">
				<MapView
					providerId={providerId}
					isStatic={false}
					userLocation={
						currentPoint
							? {
									latitude: currentPoint.latitude,
									longitude: currentPoint.longitude,
								}
							: null
					}
					livePoints={points}
					recenterTrigger={recenterTrigger}
				/>
			</View>

			<TouchableOpacity
				onPress={handleGoBack}
				style={{ top: Math.max(insets.top + 8, 16) }}
				className="absolute left-4 z-30 w-11 h-11 rounded-4xl bg-surface border border-line justify-center items-center shadow-card active:opacity-70"
				accessibilityRole="button"
				accessibilityLabel="Close recorder"
			>
				<Ionicons name="chevron-down" size={22} color={colors.ink} />
			</TouchableOpacity>

			<View
				pointerEvents="box-none"
				className="absolute bottom-0 left-0 right-0 z-20 justify-end"
			>
				<FloatingMapControls
					onOpenLayerPicker={() => setIsLayerPickerOpen(true)}
					onRecenterLocation={handleRecenterLocation}
					onOpenInfo={() =>
						Alert.alert(
							"Map Info",
							`Active Style: ${tileProviders[providerId]?.name || providerId}`,
						)
					}
				/>

				{errorMsg && (
					<View className="mx-4 mb-2 flex-row items-center gap-2 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-2.5">
						<Ionicons name="alert-circle" size={16} color={colors.dangerText} />
						<Text className="flex-1 text-[12px] font-semibold text-danger-text">
							{errorMsg}
						</Text>
					</View>
				)}

				<LiveMetricsCard
					timeValue={formattedTime}
					secondaryValue={secondaryValue}
					secondaryLabel={secondaryLabel}
					distanceValue={formattedDistance}
					distanceUnit={distanceUnitLabel}
					status={status}
					locationStatus={locationStatus}
					isBackgroundActive={isBackgroundActive}
					onExpand={(rect) => {
						setMetricsOrigin(rect);
						setIsMetricsExpanded(true);
					}}
					onRequestPermissions={requestLocationPermissions}
				/>

				<BottomControlPanel
					status={status}
					activityType={activityType}
					selectedRoute={selectedRoute}
					bottomInset={insets.bottom}
					onOpenActivityModal={() => setIsActivityTypeModalOpen(true)}
					onStartRecording={startRecording}
					onPauseRecording={pauseRecording}
					onResumeRecording={resumeRecording}
					onFinishRecording={handleFinish}
					onOpenRouteModal={() => setIsAddRouteModalOpen(true)}
				/>
			</View>

			<FullScreenMetrics
				visible={isMetricsExpanded && canExpandMetrics}
				onMinimize={() => setIsMetricsExpanded(false)}
				origin={metricsOrigin}
				formattedTime={formattedTime}
				paceValue={paceValue}
				paceUnit={paceUnitLabel}
				distanceValue={formattedDistance}
				distanceUnit={distanceUnitLabel}
				elevationValue={formattedElevation}
				elevationUnit={elevationUnitLabel}
			/>

			<Modal
				visible={isLayerPickerOpen}
				animationType="slide"
				transparent={true}
				onRequestClose={() => setIsLayerPickerOpen(false)}
			>
				<View className="flex-1 bg-overlay justify-end">
					<View className="bg-surface rounded-t-3xl p-5 max-h-[70%] shadow-2xl">
						<View className="flex-row items-center justify-between mb-4 border-b border-line pb-3">
							<View className="flex-row items-center">
								<Ionicons name="layers" size={20} color={colors.accent} />
								<Text className="text-ink font-bold text-lg ml-2">
									Choose Map Style
								</Text>
							</View>
							<TouchableOpacity
								onPress={() => setIsLayerPickerOpen(false)}
								className="bg-surface-muted p-1.5 rounded-full"
							>
								<Ionicons name="close" size={20} color={colors.inkMuted} />
							</TouchableOpacity>
						</View>

						<MapStyleSchemeToggle
							currentProviderId={providerId}
							onSelectProvider={(id) => {
								selectProvider(id);
								setIsLayerPickerOpen(false);
							}}
						/>

						<ScrollView className="space-y-2">
							{(Object.keys(tileProviders) as TileProviderId[]).map((key) => {
								const provider = tileProviders[key];
								const isSelected = providerId === key;
								return (
									<TouchableOpacity
										key={key}
										onPress={() => {
											selectProvider(key);
											setIsLayerPickerOpen(false);
										}}
										className={`p-3.5 rounded-xl border flex-row items-center justify-between my-1 ${
											isSelected
												? "bg-accent-soft border-accent"
												: "bg-surface-muted-hover border-line"
										}`}
									>
										<View className="flex-1 mr-2">
											<Text
												className={`font-semibold text-sm ${
													isSelected
														? "text-accent"
														: "text-ink"
												}`}
											>
												{provider.name}
											</Text>
										</View>
										{isSelected && (
											<Ionicons
												name="checkmark-circle"
												size={22}
												color={colors.accent}
											/>
										)}
									</TouchableOpacity>
								);
							})}
						</ScrollView>
					</View>
				</View>
			</Modal>

			<ActivityTypeModal
				visible={isActivityTypeModalOpen}
				activityType={activityType}
				onSelectActivity={(type) => setActivityType(type)}
				onClose={() => setIsActivityTypeModalOpen(false)}
			/>

			<RouteSelectionModal
				visible={isAddRouteModalOpen}
				selectedRoute={selectedRoute}
				onSelectRoute={(route) => setSelectedRoute(route)}
				onClose={() => setIsAddRouteModalOpen(false)}
			/>
		</View>
	);
}
