import { Text, View, FlatList, Pressable, Alert } from "react-native";
import { useCallback, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Swipeable } from "react-native-gesture-handler";

type SessionItem = {
  task: string;
  date: string;
  durationMinutes?: number;
};

export default function ExploreScreen() {
  const [history, setHistory] = useState<SessionItem[]>([]);

  async function loadHistory() {
    try {
      const data = await AsyncStorage.getItem("history");
      if (data) {
        setHistory(JSON.parse(data));
      } else {
        setHistory([]);
      }
    } catch (error) {
      console.log("Error loading history:", error);
    }
  }

  async function deleteSession(indexToDelete: number) {
    try {
      const updatedHistory = history.filter((_, index) => index !== indexToDelete);
      setHistory(updatedHistory);
      await AsyncStorage.setItem("history", JSON.stringify(updatedHistory));
    } catch (error) {
      console.log("Error deleting session:", error);
    }
  }

  async function clearAllHistory() {
    try {
      setHistory([]);
      await AsyncStorage.setItem("history", JSON.stringify([]));
    } catch (error) {
      console.log("Error clearing history:", error);
    }
  }

  function confirmDelete(index: number) {
    Alert.alert(
      "Delete session",
      "Do you want to remove this session from history?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => deleteSession(index),
        },
      ]
    );
  }

  function confirmClearAll() {
    Alert.alert(
      "Clear all history",
      "Do you want to delete all session history?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear All",
          style: "destructive",
          onPress: clearAllHistory,
        },
      ]
    );
  }

  function renderRightActions(index: number) {
    return (
      <Pressable
        onPress={() => confirmDelete(index)}
        style={{
          backgroundColor: "#dc2626",
          justifyContent: "center",
          alignItems: "center",
          width: 96,
          borderRadius: 18,
          marginBottom: 12,
        }}
      >
        <Text style={{ color: "white", fontSize: 16, fontWeight: "700" }}>
          Delete
        </Text>
      </Pressable>
    );
  }

  useFocusEffect(
    useCallback(() => {
      loadHistory();
    }, [])
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0b0d10" }}>
      <View
        style={{
          flex: 1,
          backgroundColor: "#0b0d10",
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: 100,
        }}
      >
        <Text
          style={{
            color: "white",
            fontSize: 24,
            fontWeight: "800",
            marginBottom: 18,
          }}
        >
          History
        </Text>

        {history.length > 0 && (
          <Pressable
            onPress={confirmClearAll}
            style={{
              backgroundColor: "#1f232a",
              paddingVertical: 14,
              borderRadius: 18,
              alignItems: "center",
              marginBottom: 14,
            }}
          >
            <Text
              style={{
                color: "#f5c84c",
                fontSize: 15,
                fontWeight: "700",
              }}
            >
              Clear All
            </Text>
          </Pressable>
        )}

        {history.length === 0 ? (
          <View
            style={{
              backgroundColor: "#14171c",
              borderRadius: 24,
              padding: 20,
            }}
          >
            <Text
              style={{
                color: "white",
                fontSize: 20,
                fontWeight: "700",
                marginBottom: 8,
              }}
            >
              No sessions yet
            </Text>
            <Text
              style={{
                color: "#8b9098",
                fontSize: 15,
                lineHeight: 22,
              }}
            >
              Finish a focus session and it will appear here.
            </Text>
          </View>
        ) : (
          <FlatList
            data={history}
            keyExtractor={(_, index) => index.toString()}
            showsVerticalScrollIndicator={false}
            renderItem={({ item, index }) => (
              <Swipeable renderRightActions={() => renderRightActions(index)}>
                <View
                  style={{
                    backgroundColor: "#14171c",
                    padding: 16,
                    borderRadius: 22,
                    marginBottom: 12,
                  }}
                >
                  <Text
                    style={{
                      color: "white",
                      fontSize: 18,
                      fontWeight: "700",
                      marginBottom: 6,
                    }}
                  >
                    {item.task}
                  </Text>

                  <Text
                    style={{
                      color: "#f5c84c",
                      fontSize: 13,
                      fontWeight: "700",
                      marginBottom: 4,
                    }}
                  >
                    {item.durationMinutes ?? 0} min
                  </Text>

                  <Text
                    style={{
                      color: "#8b9098",
                      fontSize: 14,
                    }}
                  >
                    {item.date}
                  </Text>
                </View>
              </Swipeable>
            )}
          />
        )}
      </View>
    </SafeAreaView>
  );
}