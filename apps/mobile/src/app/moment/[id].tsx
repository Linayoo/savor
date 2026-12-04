import Ionicons from "@expo/vector-icons/Ionicons";
import { fonts } from "@/theme";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { momentLine } from "@/kinds";
import { photoUri, useMoments } from "../../moments";

// One line of the caption's text (styles.text). With text, the photo gets
// the height it has with a one-line caption, however long the text is; the
// page scrolls to the rest (#8).
const LINE_HEIGHT = 26;

export default function MomentPhotos() {
  const { id, photo } = useLocalSearchParams<{ id: string; photo?: string }>();
  const { moments } = useMoments();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const moment = moments.find((m) => m.id === id);
  // Only the photos that are here; others are still on their way
  const photos = (moment?.photos ?? []).flatMap(({ id, fileName }) =>
    fileName === null ? [] : [{ id, uri: photoUri(fileName) }],
  );
  const startIndex = Math.max(
    0,
    photos.findIndex((p) => p.id === photo),
  );

  const [index, setIndex] = useState(startIndex);
  // Measured: the page under the close button, the caption and its text
  const [pageHeight, setPageHeight] = useState(0);
  const [captionHeight, setCaptionHeight] = useState(0);
  const [textHeight, setTextHeight] = useState(0);

  if (!moment) return <View style={styles.screen} />;

  const measured =
    pageHeight > 0 && captionHeight > 0 && (!moment.text || textHeight > 0);
  // A short caption leaves the photo the rest of the page, as before; a
  // longer one counts as one line, so it never shrinks the photo
  const shortCaption =
    captionHeight - textHeight + Math.min(textHeight, LINE_HEIGHT);
  const photoHeight = measured ? pageHeight - shortCaption : 0;

  return (
    <View style={styles.screen}>
      <View style={[styles.top, { paddingTop: insets.top }]}>
        <Pressable
          onPress={() => router.back()}
          style={styles.close}
          accessibilityLabel="Close"
        >
          <Ionicons name="close" size={26} color="#F3EBDD" />
        </Pressable>
        <View style={styles.dots}>
          {photos.length > 1 &&
            photos.map((p, i) => (
              <View
                key={p.id}
                style={[styles.dot, i === index && styles.dotActive]}
              />
            ))}
        </View>
        <View style={styles.close} />
      </View>

      {/* One page that scrolls vertically to a long text. Each scroll view
          keeps to its own direction once a drag starts, so reading doesn't
          swipe photos, and swiping doesn't scroll the page. */}
      <ScrollView
        testID="viewer-page"
        style={styles.page}
        onLayout={(e) => setPageHeight(e.nativeEvent.layout.height)}
        directionalLockEnabled
        alwaysBounceVertical={false}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ height: photoHeight }}>
          {measured && (
            <FlatList
              testID="viewer-photos"
              data={photos}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              keyExtractor={(p) => p.id}
              initialScrollIndex={startIndex}
              getItemLayout={(_, i) => ({
                length: width,
                offset: width * i,
                index: i,
              })}
              onMomentumScrollEnd={(e) =>
                setIndex(Math.round(e.nativeEvent.contentOffset.x / width))
              }
              renderItem={({ item }) => (
                <Image
                  source={{ uri: item.uri }}
                  style={{ width, height: photoHeight }}
                  resizeMode="contain"
                />
              )}
            />
          )}
        </View>

        <View
          testID="viewer-caption"
          onLayout={(e) => setCaptionHeight(e.nativeEvent.layout.height)}
          style={[styles.caption, { paddingBottom: insets.bottom + 16 }]}
        >
          <Text style={styles.date}>{momentLine(moment)}</Text>
          {moment.text ? (
            <Text
              testID="viewer-text"
              onLayout={(e) => setTextHeight(e.nativeEvent.layout.height)}
              style={styles.text}
            >
              {moment.text}
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#1E1A17" },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
  },
  close: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  dots: { flexDirection: "row", gap: 8 },
  page: { flex: 1 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#6B6158" },
  dotActive: { backgroundColor: "#F3EBDD" },
  caption: { paddingHorizontal: 24, paddingTop: 16, gap: 6 },
  date: { fontFamily: fonts.body, fontSize: 13, color: "#B5A999" },
  text: {
    fontFamily: fonts.serif,
    fontSize: 18,
    lineHeight: LINE_HEIGHT,
    color: "#F3EBDD",
  },
});
