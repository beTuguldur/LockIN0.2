import {
  Text,
  View,
  TextInput,
  Pressable,
  AppState,
  ScrollView,
  Modal,
  Animated,
  Easing,
} from "react-native";
import { useEffect, useRef, useState, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "expo-router";
import * as Notifications from "expo-notifications";
import Svg, { Circle } from "react-native-svg";

type SessionItem = {
  task: string;
  date: string;
  durationMinutes: number;
};

const FAIL_MESSAGES = [
  "bruh… that was weak 💀",
  "focus lasted 2 minutes 😭",
  "nah you folded",
  "discipline left the chat",
  "we go again",
  "you really left like that? 💀",
  "stay locked in next time",
];

const DAILY_REMINDER_MESSAGES = [
  "you didn’t lock in today 👀",
  "streak check. don’t fold.",
  "one session and your streak stays alive 🔥",
  "LockIN is waiting. run one session.",
  "don’t let the day end like this 💀",
];

const XP_PER_SESSION = 10;

const DEFAULT_TAB_BAR_STYLE = {
  position: "absolute" as const,
  left: 18,
  right: 18,
  bottom: 24,
  height: 78,
  backgroundColor: "#14171c",
  borderTopWidth: 0,
  borderRadius: 28,
  paddingTop: 10,
  paddingBottom: 12,
};

const DAILY_REMINDER_HOUR = 19;
const DAILY_REMINDER_MINUTE = 0;
const DAILY_REMINDER_STORAGE_KEY = "dailyReminderNotificationId";

const RING_SIZE = 188;
const RING_STROKE = 8;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function getLevelFromXp(xp: number) {
  return Math.floor(xp / 100) + 1;
}

function getXpIntoCurrentLevel(xp: number) {
  return xp % 100;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function TimerRing({
  progressAnim,
  minutes,
  secs,
  sublabel,
}: {
  progressAnim: Animated.Value;
  minutes: number;
  secs: number;
  sublabel: string;
}) {
  const strokeDashoffset = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [RING_CIRCUMFERENCE, 0],
  });

  const progressValue =
    // @ts-expect-error internal access works here for positioning the dot
    typeof progressAnim.__getValue === "function" ? progressAnim.__getValue() : 1;

  const progress = Math.max(0, Math.min(1, Number(progressValue)));
  const angle = -Math.PI / 2 + 2 * Math.PI * progress;
  const dotX = RING_SIZE / 2 + RING_RADIUS * Math.cos(angle);
  const dotY = RING_SIZE / 2 + RING_RADIUS * Math.sin(angle);

  return (
    <View
      style={{
        width: RING_SIZE,
        height: RING_SIZE,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg width={RING_SIZE} height={RING_SIZE} style={{ position: "absolute" }}>
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          stroke="#23272f"
          strokeWidth={RING_STROKE}
          fill="transparent"
        />

        <AnimatedCircle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          stroke="#f5c84c"
          strokeWidth={RING_STROKE}
          fill="transparent"
          strokeLinecap="round"
          strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
          strokeDashoffset={strokeDashoffset}
          rotation="-90"
          origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
        />

        <Circle cx={dotX} cy={dotY} r={8} fill="rgba(245,200,76,0.16)" />
        <Circle cx={dotX} cy={dotY} r={5} fill="rgba(245,200,76,0.36)" />
        <Circle cx={dotX} cy={dotY} r={3.5} fill="#f5c84c" />
      </Svg>

      <View
        style={{
          width: RING_SIZE - 28,
          height: RING_SIZE - 28,
          borderRadius: 999,
          backgroundColor: "#111317",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text
          style={{
            color: "white",
            fontSize: 42,
            fontWeight: "800",
            letterSpacing: -2,
          }}
        >
          {minutes}:{secs < 10 ? `0${secs}` : secs}
        </Text>
        <Text style={{ color: "#8b9098", fontSize: 13, marginTop: 6 }}>
          {sublabel}
        </Text>
      </View>
    </View>
  );
}

export default function HomeScreen() {
  const navigation = useNavigation();

  const [focusTime, setFocusTime] = useState(25 * 60);
  const [seconds, setSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [sessionsToday, setSessionsToday] = useState(0);
  const [task, setTask] = useState("");
  const [streak, setStreak] = useState(0);
  const [lastStudyDate, setLastStudyDate] = useState("");
  const [lastSessionDate, setLastSessionDate] = useState("");
  const [endTime, setEndTime] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [failMessage, setFailMessage] = useState("");
  const [xp, setXp] = useState(0);

  const [showStartModal, setShowStartModal] = useState(false);
  const [showFocusGuide, setShowFocusGuide] = useState(false);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const notificationIdRef = useRef<string | null>(null);
  const completedRef = useRef(false);
  const backgroundTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const progressAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    loadSavedData();
    requestNotificationPermission();
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadFocusTime();
      restoreRunningTimer();
      void syncDailyReminder();
    }, [])
  );

  useEffect(() => {
    saveData();
  }, [sessionsToday, task, streak, lastStudyDate, lastSessionDate, xp]);

  useEffect(() => {
    void syncDailyReminder();
  }, [sessionsToday]);

  useEffect(() => {
    const parent = navigation.getParent();

    if (!parent) return;

    if (running) {
      parent.setOptions({
        tabBarStyle: { display: "none" },
      });
    } else {
      parent.setOptions({
        tabBarStyle: DEFAULT_TAB_BAR_STYLE,
      });
    }

    return () => {
      parent.setOptions({
        tabBarStyle: DEFAULT_TAB_BAR_STYLE,
      });
    };
  }, [running, navigation]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "background" && running) {
        if (backgroundTimeoutRef.current) {
          clearTimeout(backgroundTimeoutRef.current);
        }

        backgroundTimeoutRef.current = setTimeout(() => {
          void failSession();
        }, 2000);
      }

      if (nextState === "active") {
        if (backgroundTimeoutRef.current) {
          clearTimeout(backgroundTimeoutRef.current);
          backgroundTimeoutRef.current = null;
        }

        void refreshTimerFromEndTime();
      }
    });

    return () => {
      subscription.remove();

      if (backgroundTimeoutRef.current) {
        clearTimeout(backgroundTimeoutRef.current);
        backgroundTimeoutRef.current = null;
      }
    };
  }, [running]);

  useEffect(() => {
    if (focusTime > 0) {
      progressAnim.setValue(seconds / focusTime);
    }
  }, [focusTime, seconds, progressAnim]);

  useEffect(() => {
    if (!running) {
      progressAnim.stopAnimation();
      const ratio = focusTime > 0 ? seconds / focusTime : 1;
      progressAnim.setValue(Math.max(0, Math.min(1, ratio)));
      return;
    }

    progressAnim.stopAnimation();

    Animated.timing(progressAnim, {
      toValue: 0,
      duration: seconds * 1000,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();
  }, [running, seconds, focusTime, progressAnim]);

  useEffect(() => {
    if (running && endTime) {
      startVisualTimer();
    } else {
      stopVisualTimer();
    }

    return () => {
      stopVisualTimer();
    };
  }, [running, endTime]);

  async function requestNotificationPermission() {
    try {
      const settings = await Notifications.getPermissionsAsync();
      if (!settings.granted) {
        await Notifications.requestPermissionsAsync();
      }
    } catch (error) {
      console.log("Error requesting notification permission:", error);
    }
  }

  async function loadFocusTime() {
    try {
      const savedTime = await AsyncStorage.getItem("focusTime");
      const minutes = savedTime !== null ? Number(savedTime) : 25;
      const newSeconds = minutes * 60;

      setFocusTime(newSeconds);

      const savedEndTime = await AsyncStorage.getItem("timerEndTime");
      if (!savedEndTime) {
        setSeconds(newSeconds);
      }
    } catch (error) {
      console.log("Error loading focus time:", error);
    }
  }

  async function loadSavedData() {
    try {
      const savedSessions = await AsyncStorage.getItem("sessionsToday");
      const savedTask = await AsyncStorage.getItem("currentTask");
      const savedStreak = await AsyncStorage.getItem("streak");
      const savedStudyDate = await AsyncStorage.getItem("lastStudyDate");
      const savedSessionDate = await AsyncStorage.getItem("lastSessionDate");
      const savedTime = await AsyncStorage.getItem("focusTime");
      const savedEndTime = await AsyncStorage.getItem("timerEndTime");
      const savedRunning = await AsyncStorage.getItem("timerRunning");
      const savedXp = await AsyncStorage.getItem("xp");

      const today = new Date().toDateString();
      const minutes = savedTime !== null ? Number(savedTime) : 25;
      const newSeconds = minutes * 60;

      setFocusTime(newSeconds);

      if (savedTask !== null) setTask(savedTask);
      if (savedStreak !== null) setStreak(Number(savedStreak));
      if (savedStudyDate !== null) setLastStudyDate(savedStudyDate);
      if (savedSessionDate !== null) setLastSessionDate(savedSessionDate);
      if (savedXp !== null) setXp(Number(savedXp));

      if (savedSessions !== null && savedSessionDate === today) {
        setSessionsToday(Number(savedSessions));
      } else {
        setSessionsToday(0);
      }

      if (savedEndTime && savedRunning === "true") {
        const parsedEndTime = Number(savedEndTime);
        const remaining = Math.max(
          0,
          Math.ceil((parsedEndTime - Date.now()) / 1000)
        );

        if (remaining > 0) {
          setEndTime(parsedEndTime);
          setSeconds(remaining);
          setRunning(true);
        } else {
          setEndTime(null);
          setSeconds(newSeconds);
          setRunning(false);
          await AsyncStorage.removeItem("timerEndTime");
          await AsyncStorage.setItem("timerRunning", "false");
        }
      } else {
        setSeconds(newSeconds);
      }
    } catch (error) {
      console.log("Error loading data:", error);
    }
  }

  async function saveData() {
    try {
      await AsyncStorage.setItem("sessionsToday", sessionsToday.toString());
      await AsyncStorage.setItem("currentTask", task);
      await AsyncStorage.setItem("streak", streak.toString());
      await AsyncStorage.setItem("lastStudyDate", lastStudyDate);
      await AsyncStorage.setItem("lastSessionDate", lastSessionDate);
      await AsyncStorage.setItem("xp", xp.toString());
    } catch (error) {
      console.log("Error saving data:", error);
    }
  }

  async function saveHistoryItem() {
    try {
      const newSession: SessionItem = {
        task: task.trim() ? task : "No task",
        date: new Date().toLocaleString(),
        durationMinutes: Math.max(1, Math.floor(focusTime / 60)),
      };

      const existingHistory = await AsyncStorage.getItem("history");
      let parsedHistory: SessionItem[] = [];

      if (existingHistory) {
        parsedHistory = JSON.parse(existingHistory);
      }

      parsedHistory.unshift(newSession);
      await AsyncStorage.setItem("history", JSON.stringify(parsedHistory));
    } catch (error) {
      console.log("Error saving history:", error);
    }
  }

  async function handleSessionComplete() {
    const today = new Date().toDateString();

    setSessionsToday((prev) => prev + 1);
    setLastSessionDate(today);
    setXp((prev) => prev + XP_PER_SESSION);

    let newStreak = 1;

    if (!lastStudyDate) {
      newStreak = 1;
    } else {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      if (lastStudyDate === yesterday.toDateString()) {
        newStreak = streak + 1;
      } else if (lastStudyDate === today) {
        newStreak = streak;
      } else {
        newStreak = 1;
      }
    }

    setStreak(newStreak);
    setLastStudyDate(today);

    await saveHistoryItem();
  }

  function startVisualTimer() {
    stopVisualTimer();

    intervalRef.current = setInterval(() => {
      if (!endTime) return;

      const remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
      setSeconds(remaining);

      if (remaining <= 0) {
        stopVisualTimer();
        void finishTimer();
      }
    }, 1000);
  }

  function stopVisualTimer() {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }

  async function scheduleEndNotification(secondsUntilEnd: number) {
    try {
      if (notificationIdRef.current) {
        await Notifications.cancelScheduledNotificationAsync(
          notificationIdRef.current
        );
      }

      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: "Focus session finished",
          body: task.trim()
            ? `Done: ${task}`
            : "Your focus session is complete.",
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: Math.max(1, secondsUntilEnd),
        },
      });

      notificationIdRef.current = id;
    } catch (error) {
      console.log("Error scheduling notification:", error);
    }
  }

  async function getStoredDailyReminderId() {
    try {
      return await AsyncStorage.getItem(DAILY_REMINDER_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  async function clearStoredDailyReminderId() {
    try {
      await AsyncStorage.removeItem(DAILY_REMINDER_STORAGE_KEY);
    } catch {}
  }

  async function cancelDailyReminder() {
    try {
      const storedId = await getStoredDailyReminderId();

      if (storedId) {
        await Notifications.cancelScheduledNotificationAsync(storedId);
        await clearStoredDailyReminderId();
      }
    } catch (error) {
      console.log("Error cancelling daily reminder:", error);
    }
  }

  async function scheduleDailyReminder() {
    try {
      const existingId = await getStoredDailyReminderId();
      if (existingId) return;

      const randomMessage =
        DAILY_REMINDER_MESSAGES[
          Math.floor(Math.random() * DAILY_REMINDER_MESSAGES.length)
        ];

      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: "LockIN reminder",
          body: randomMessage,
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: DAILY_REMINDER_HOUR,
          minute: DAILY_REMINDER_MINUTE,
        },
      });

      await AsyncStorage.setItem(DAILY_REMINDER_STORAGE_KEY, id);
    } catch (error) {
      console.log("Error scheduling daily reminder:", error);
    }
  }

  async function syncDailyReminder() {
    try {
      if (sessionsToday > 0) {
        await cancelDailyReminder();
      } else {
        await scheduleDailyReminder();
      }
    } catch (error) {
      console.log("Error syncing daily reminder:", error);
    }
  }

  async function reallyStartTimer() {
    try {
      completedRef.current = false;
      setFailed(false);
      setFailMessage("");
      setShowStartModal(false);
      setShowFocusGuide(false);

      if (backgroundTimeoutRef.current) {
        clearTimeout(backgroundTimeoutRef.current);
        backgroundTimeoutRef.current = null;
      }

      const end = Date.now() + seconds * 1000;

      setRunning(true);
      setEndTime(end);

      await AsyncStorage.setItem("timerEndTime", end.toString());
      await AsyncStorage.setItem("timerRunning", "true");

      await scheduleEndNotification(seconds);
    } catch (error) {
      console.log("Error starting timer:", error);
    }
  }

  function openStartModal() {
    setShowStartModal(true);
  }

  async function pauseTimer() {
    try {
      stopVisualTimer();
      setRunning(false);

      if (endTime) {
        const remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
        setSeconds(remaining);
      }

      setEndTime(null);

      await AsyncStorage.removeItem("timerEndTime");
      await AsyncStorage.setItem("timerRunning", "false");

      if (notificationIdRef.current) {
        await Notifications.cancelScheduledNotificationAsync(
          notificationIdRef.current
        );
        notificationIdRef.current = null;
      }
    } catch (error) {
      console.log("Error pausing timer:", error);
    }
  }

  async function resetTimer() {
    try {
      completedRef.current = false;
      stopVisualTimer();
      setRunning(false);
      setEndTime(null);
      setFailed(false);
      setFailMessage("");
      setShowStartModal(false);
      setShowFocusGuide(false);
      setSeconds(focusTime);

      progressAnim.stopAnimation();
      progressAnim.setValue(1);

      if (backgroundTimeoutRef.current) {
        clearTimeout(backgroundTimeoutRef.current);
        backgroundTimeoutRef.current = null;
      }

      await AsyncStorage.removeItem("timerEndTime");
      await AsyncStorage.setItem("timerRunning", "false");

      if (notificationIdRef.current) {
        await Notifications.cancelScheduledNotificationAsync(
          notificationIdRef.current
        );
        notificationIdRef.current = null;
      }
    } catch (error) {
      console.log("Error resetting timer:", error);
    }
  }

  async function finishTimer() {
    try {
      if (completedRef.current) return;
      completedRef.current = true;

      setRunning(false);
      setEndTime(null);
      setSeconds(focusTime);
      progressAnim.stopAnimation();
      progressAnim.setValue(1);

      if (backgroundTimeoutRef.current) {
        clearTimeout(backgroundTimeoutRef.current);
        backgroundTimeoutRef.current = null;
      }

      await AsyncStorage.removeItem("timerEndTime");
      await AsyncStorage.setItem("timerRunning", "false");

      if (notificationIdRef.current) {
        notificationIdRef.current = null;
      }

      await handleSessionComplete();
    } catch (error) {
      console.log("Error finishing timer:", error);
    }
  }

  async function failSession() {
    try {
      if (!running) return;

      const randomMessage =
        FAIL_MESSAGES[Math.floor(Math.random() * FAIL_MESSAGES.length)];

      completedRef.current = true;
      stopVisualTimer();
      setRunning(false);
      setEndTime(null);
      setFailed(true);
      setFailMessage(randomMessage);
      setSeconds(focusTime);
      progressAnim.stopAnimation();
      progressAnim.setValue(1);

      if (backgroundTimeoutRef.current) {
        clearTimeout(backgroundTimeoutRef.current);
        backgroundTimeoutRef.current = null;
      }

      await AsyncStorage.removeItem("timerEndTime");
      await AsyncStorage.setItem("timerRunning", "false");

      if (notificationIdRef.current) {
        await Notifications.cancelScheduledNotificationAsync(
          notificationIdRef.current
        );
        notificationIdRef.current = null;
      }
    } catch (error) {
      console.log("Error failing session:", error);
    }
  }

  async function restoreRunningTimer() {
    try {
      const savedEndTime = await AsyncStorage.getItem("timerEndTime");
      const savedRunning = await AsyncStorage.getItem("timerRunning");

      if (savedEndTime && savedRunning === "true") {
        const parsedEndTime = Number(savedEndTime);
        const remaining = Math.max(
          0,
          Math.ceil((parsedEndTime - Date.now()) / 1000)
        );

        if (remaining > 0) {
          completedRef.current = false;
          setEndTime(parsedEndTime);
          setSeconds(remaining);
          setRunning(true);
        } else {
          await finishTimer();
        }
      }
    } catch (error) {
      console.log("Error restoring timer:", error);
    }
  }

  async function refreshTimerFromEndTime() {
    try {
      const savedEndTime = await AsyncStorage.getItem("timerEndTime");
      const savedRunning = await AsyncStorage.getItem("timerRunning");

      if (savedEndTime && savedRunning === "true") {
        const parsedEndTime = Number(savedEndTime);
        const remaining = Math.max(
          0,
          Math.ceil((parsedEndTime - Date.now()) / 1000)
        );

        if (remaining > 0) {
          setEndTime(parsedEndTime);
          setSeconds(remaining);
          setRunning(true);
        } else {
          await finishTimer();
        }
      }
    } catch (error) {
      console.log("Error refreshing timer:", error);
    }
  }

  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const focusMinutes = Math.floor(focusTime / 60);
  const level = getLevelFromXp(xp);
  const xpIntoLevel = getXpIntoCurrentLevel(xp);

  if (failed) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#0b0d10" }}>
        <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 24 }}>
          <View
            style={{
              backgroundColor: "#14171c",
              borderRadius: 28,
              padding: 24,
              alignItems: "center",
            }}
          >
            <Text
              style={{
                fontSize: 34,
                fontWeight: "bold",
                color: "white",
                marginBottom: 10,
              }}
            >
              session failed 💀
            </Text>
            <Text
              style={{
                fontSize: 18,
                color: "#f5c84c",
                marginBottom: 10,
                textAlign: "center",
              }}
            >
              {failMessage}
            </Text>
            <Text style={{ fontSize: 15, color: "#8b9098", marginBottom: 24 }}>
              run it back.
            </Text>
            <Pressable
              onPress={() => {
                setFailed(false);
                setSeconds(focusTime);
              }}
              style={{
                backgroundColor: "#f5c84c",
                width: "100%",
                paddingVertical: 16,
                borderRadius: 18,
                alignItems: "center",
              }}
            >
              <Text style={{ color: "#111", fontSize: 17, fontWeight: "800" }}>
                Try Again
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (running) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#0b0d10" }}>
        <View
          style={{
            flex: 1,
            paddingHorizontal: 24,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Text style={{ color: "#8b9098", fontSize: 14, marginBottom: 12 }}>
            LOCKIN MODE
          </Text>
          <View
            style={{
              backgroundColor: "#17191d",
              paddingHorizontal: 18,
              paddingVertical: 10,
              borderRadius: 999,
              marginBottom: 22,
            }}
          >
            <Text style={{ color: "white", fontSize: 14, fontWeight: "600" }}>
              {task ? task : "No task selected"}
            </Text>
          </View>

          <View style={{ marginBottom: 22 }}>
            <TimerRing
              progressAnim={progressAnim}
              minutes={minutes}
              secs={secs}
              sublabel="Stay in app or fail"
            />
          </View>

          <View style={{ width: "100%", gap: 12 }}>
            <Pressable
              onPress={pauseTimer}
              style={{
                backgroundColor: "#f5c84c",
                paddingVertical: 16,
                borderRadius: 20,
                alignItems: "center",
              }}
            >
              <Text style={{ color: "#111", fontSize: 18, fontWeight: "800" }}>
                Pause
              </Text>
            </Pressable>

            <Pressable
              onPress={resetTimer}
              style={{
                backgroundColor: "#1f232a",
                paddingVertical: 16,
                borderRadius: 20,
                alignItems: "center",
              }}
            >
              <Text style={{ color: "white", fontSize: 17, fontWeight: "700" }}>
                End Session
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0b0d10" }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: 128,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ alignItems: "center", marginTop: 4, marginBottom: 14 }}>
          <Text
            style={{
              color: "white",
              fontSize: 22,
              fontWeight: "800",
              letterSpacing: 1,
            }}
          >
            LOCKIN
          </Text>
          <Text
            style={{
              color: "#8b9098",
              fontSize: 13,
              marginTop: 4,
              marginBottom: 10,
              textAlign: "center",
            }}
          >
            Lock in. Get it done.
          </Text>
        </View>

        <View style={{ alignItems: "center", marginBottom: 14 }}>
          <View
            style={{
              backgroundColor: "#17191d",
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 999,
              minWidth: 220,
              alignItems: "center",
            }}
          >
            <Text style={{ color: "white", fontSize: 14, fontWeight: "600" }}>
              {task ? task : "No task selected"}
            </Text>
            <Text style={{ color: "#8b9098", fontSize: 11, marginTop: 2 }}>
              Focus session
            </Text>
          </View>
        </View>

        <View style={{ alignItems: "center", marginBottom: 14 }}>
          <TimerRing
            progressAnim={progressAnim}
            minutes={minutes}
            secs={secs}
            sublabel={`${focusMinutes} min session`}
          />
        </View>

        <View
          style={{
            flexDirection: "row",
            justifyContent: "center",
            gap: 10,
            marginBottom: 16,
          }}
        >
          <View
            style={{
              backgroundColor: "#17191d",
              borderRadius: 999,
              paddingHorizontal: 14,
              paddingVertical: 10,
            }}
          >
            <Text style={{ color: "white", fontSize: 13, fontWeight: "600" }}>
              Today {sessionsToday}
            </Text>
          </View>

          <View
            style={{
              backgroundColor: "#17191d",
              borderRadius: 999,
              paddingHorizontal: 14,
              paddingVertical: 10,
            }}
          >
            <Text style={{ color: "#f5c84c", fontSize: 13, fontWeight: "700" }}>
              🔥 {streak} day
            </Text>
          </View>

          <View
            style={{
              backgroundColor: "#17191d",
              borderRadius: 999,
              paddingHorizontal: 14,
              paddingVertical: 10,
            }}
          >
            <Text style={{ color: "white", fontSize: 13, fontWeight: "600" }}>
              Lv {level}
            </Text>
          </View>
        </View>

        <View
          style={{
            backgroundColor: "#14171c",
            borderRadius: 22,
            padding: 14,
            marginBottom: 12,
          }}
        >
          <Text style={{ color: "#8b9098", fontSize: 12, marginBottom: 8 }}>
            Task
          </Text>

          <TextInput
            value={task}
            onChangeText={setTask}
            placeholder="What are you focusing on?"
            placeholderTextColor="#666b74"
            style={{
              backgroundColor: "#1b1f25",
              color: "white",
              borderRadius: 18,
              paddingHorizontal: 16,
              paddingVertical: 14,
              fontSize: 16,
            }}
          />
        </View>

        <View
          style={{
            backgroundColor: "#14171c",
            borderRadius: 22,
            padding: 14,
            marginBottom: 14,
          }}
        >
          <Text style={{ color: "#8b9098", fontSize: 12, marginBottom: 8 }}>
            Progress to next level
          </Text>

          <Text
            style={{
              color: "white",
              fontSize: 16,
              fontWeight: "700",
              marginBottom: 10,
            }}
          >
            {xpIntoLevel}/100 XP
          </Text>

          <View
            style={{
              height: 10,
              backgroundColor: "#23272f",
              borderRadius: 999,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: `${xpIntoLevel}%`,
                height: "100%",
                backgroundColor: "#f5c84c",
                borderRadius: 999,
              }}
            />
          </View>
        </View>

        <View
          style={{
            flexDirection: "row",
            gap: 12,
            marginTop: 2,
            marginBottom: 6,
          }}
        >
          <Pressable
            onPress={openStartModal}
            style={{
              flex: 1,
              backgroundColor: "#f5c84c",
              paddingVertical: 15,
              borderRadius: 20,
              alignItems: "center",
            }}
          >
            <Text style={{ color: "#111", fontSize: 17, fontWeight: "800" }}>
              Start
            </Text>
          </Pressable>

          <Pressable
            onPress={resetTimer}
            style={{
              flex: 1,
              backgroundColor: "#1f232a",
              paddingVertical: 15,
              borderRadius: 20,
              alignItems: "center",
            }}
          >
            <Text style={{ color: "white", fontSize: 17, fontWeight: "700" }}>
              Reset
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal visible={showStartModal} transparent animationType="fade">
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.55)",
            justifyContent: "center",
            paddingHorizontal: 20,
          }}
        >
          <View
            style={{
              backgroundColor: "#14171c",
              borderRadius: 24,
              padding: 22,
            }}
          >
            <Text
              style={{
                color: "white",
                fontSize: 24,
                fontWeight: "700",
                marginBottom: 10,
              }}
            >
              LockIN mode
            </Text>

            <Text
              style={{
                color: "#cbd5e1",
                fontSize: 15,
                lineHeight: 22,
                marginBottom: 18,
              }}
            >
              Want fewer distractions before starting?
            </Text>

            <Text
              style={{
                color: "#8b9098",
                fontSize: 14,
                lineHeight: 22,
                marginBottom: 20,
              }}
            >
              • Turn on Focus / Do Not Disturb{"\n"}
              • Stay in the app{"\n"}
              • If you leave for 2+ seconds, session fails
            </Text>

            <Pressable
              onPress={() => {
                setShowStartModal(false);
                setShowFocusGuide(true);
              }}
              style={{
                backgroundColor: "#f5c84c",
                paddingVertical: 15,
                borderRadius: 18,
                alignItems: "center",
                marginBottom: 10,
              }}
            >
              <Text style={{ color: "#111", fontSize: 17, fontWeight: "800" }}>
                Turn on Focus first
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                void reallyStartTimer();
              }}
              style={{
                backgroundColor: "#1f232a",
                paddingVertical: 15,
                borderRadius: 18,
                alignItems: "center",
                marginBottom: 10,
              }}
            >
              <Text style={{ color: "white", fontSize: 16, fontWeight: "600" }}>
                Start anyway
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setShowStartModal(false)}
              style={{ alignItems: "center", paddingVertical: 4 }}
            >
              <Text style={{ color: "#8b9098", fontSize: 15, fontWeight: "600" }}>
                Cancel
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={showFocusGuide} transparent animationType="slide">
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.55)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              backgroundColor: "#14171c",
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              paddingHorizontal: 20,
              paddingTop: 20,
              paddingBottom: 28,
            }}
          >
            <Text
              style={{
                color: "white",
                fontSize: 24,
                fontWeight: "700",
                marginBottom: 12,
              }}
            >
              Turn on Focus
            </Text>

            <Text
              style={{
                color: "#cbd5e1",
                fontSize: 15,
                lineHeight: 24,
                marginBottom: 18,
              }}
            >
              Want fewer distractions? Do this before starting:
            </Text>

            <View
              style={{
                backgroundColor: "#1b1f25",
                borderRadius: 18,
                padding: 16,
                marginBottom: 18,
              }}
            >
              <Text style={{ color: "white", fontSize: 15, lineHeight: 24 }}>
                1. Open Control Center{"\n"}
                2. Tap Focus{"\n"}
                3. Choose Do Not Disturb{"\n"}
                4. Come back and tap I’m ready
              </Text>
            </View>

            <Pressable
              onPress={() => {
                void reallyStartTimer();
              }}
              style={{
                backgroundColor: "#f5c84c",
                paddingVertical: 16,
                borderRadius: 18,
                alignItems: "center",
                marginBottom: 10,
              }}
            >
              <Text style={{ color: "#111", fontSize: 17, fontWeight: "800" }}>
                I’m ready
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setShowFocusGuide(false);
                setShowStartModal(true);
              }}
              style={{
                backgroundColor: "#1f232a",
                paddingVertical: 16,
                borderRadius: 18,
                alignItems: "center",
              }}
            >
              <Text style={{ color: "white", fontSize: 16, fontWeight: "600" }}>
                Back
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}