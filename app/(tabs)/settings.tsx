import { Text, View, Pressable, Modal } from "react-native";
import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import { Picker } from "@react-native-picker/picker";

export default function SettingsScreen() {
  const [selectedTime, setSelectedTime] = useState(25);
  const [tempTime, setTempTime] = useState(25);
  const [modalVisible, setModalVisible] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    try {
      const savedTime = await AsyncStorage.getItem("focusTime");
      const minutes = savedTime !== null ? Number(savedTime) : 25;
      setSelectedTime(minutes);
      setTempTime(minutes);
    } catch (error) {
      console.log("Error loading settings:", error);
    }
  }

  async function saveFocusTime() {
    try {
      setSelectedTime(tempTime);
      await AsyncStorage.setItem("focusTime", tempTime.toString());
      setModalVisible(false);
    } catch (error) {
      console.log("Error saving settings:", error);
    }
  }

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
          Settings
        </Text>

        <View
          style={{
            backgroundColor: "#14171c",
            borderRadius: 24,
            padding: 18,
            marginBottom: 16,
          }}
        >
          <Text
            style={{
              color: "#8b9098",
              fontSize: 12,
              marginBottom: 8,
            }}
          >
            Current session length
          </Text>

          <Text
            style={{
              color: "white",
              fontSize: 30,
              fontWeight: "800",
              marginBottom: 6,
            }}
          >
            {selectedTime} min
          </Text>

          <Text
            style={{
              color: "#8b9098",
              fontSize: 14,
            }}
          >
            Pick the focus duration that works best for you.
          </Text>
        </View>

        <Pressable
          onPress={() => setModalVisible(true)}
          style={{
            backgroundColor: "#f5c84c",
            paddingVertical: 16,
            borderRadius: 18,
            alignItems: "center",
          }}
        >
          <Text
            style={{
              color: "#111",
              fontSize: 17,
              fontWeight: "800",
            }}
          >
            Change Session Length
          </Text>
        </Pressable>

        <Modal visible={modalVisible} transparent animationType="slide">
          <View
            style={{
              flex: 1,
              justifyContent: "flex-end",
              backgroundColor: "rgba(0,0,0,0.55)",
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
                  fontSize: 22,
                  fontWeight: "800",
                  textAlign: "center",
                  marginBottom: 8,
                }}
              >
                Pick focus time
              </Text>

              <Text
                style={{
                  color: "#8b9098",
                  fontSize: 15,
                  textAlign: "center",
                  marginBottom: 16,
                }}
              >
                Swipe the roller to choose your session length
              </Text>

              <View
                style={{
                  backgroundColor: "#1b1f25",
                  borderRadius: 18,
                  overflow: "hidden",
                  marginBottom: 18,
                }}
              >
                <Picker
                  selectedValue={tempTime}
                  onValueChange={(itemValue) => setTempTime(Number(itemValue))}
                  itemStyle={{ color: "white", fontSize: 22 }}
                >
                  {Array.from({ length: 96 }, (_, i) => i + 25).map((minute) => (  //time option
                    <Picker.Item
                      key={minute}
                      label={`${minute} min`}
                      value={minute}
                    />
                  ))}
                </Picker>
              </View>

              <Pressable
                onPress={saveFocusTime}
                style={{
                  backgroundColor: "#f5c84c",
                  paddingVertical: 16,
                  borderRadius: 18,
                  alignItems: "center",
                  marginBottom: 10,
                }}
              >
                <Text
                  style={{
                    color: "#111",
                    fontSize: 17,
                    fontWeight: "800",
                  }}
                >
                  Save
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setTempTime(selectedTime);
                  setModalVisible(false);
                }}
                style={{
                  backgroundColor: "#1f232a",
                  paddingVertical: 16,
                  borderRadius: 18,
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    color: "white",
                    fontSize: 16,
                    fontWeight: "700",
                  }}
                >
                  Cancel
                </Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    </SafeAreaView>
  );
}