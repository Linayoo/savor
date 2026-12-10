import { router } from "expo-router";
import { useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { KindChips } from "@/components/kind-chips";
import {
  KIND_LIST,
  kindFilterOf,
  kindFilterMoments,
  matchesKind,
  type KindFilter,
} from "@/kinds";
import { fonts } from "@/theme";
import { photoUri, useMoments } from "../../moments";

// The card's order, then the sparkle
const ROW_ORDER: readonly KindFilter[] = [...KIND_LIST, "none"];

// "Nature photos", "Photos without a kind"
const photosLabel = (kind: KindFilter) =>
  kind === "none"
    ? "Photos without a kind"
    : kindFilterMoments(kind).replace("moments", "photos");

const GAP = 4;
const PADDING = 16;

export default function Gallery() {
  const { moments } = useMoments();
  const { width } = useWindowDimensions();
  const size = (width - PADDING * 2 - GAP * 2) / 3;
  // Separate from the timeline's, and gone on restart (spec 013)
  const [kindFilter, setKindFilter] = useState<KindFilter | null>(null);

  // Photos on their way from another device join once they're here
  const withPhotos = moments.filter((m) =>
    (m.photos ?? []).some((p) => p.fileName !== null),
  );
  const present = new Set(withPhotos.map(kindFilterOf));
  const rowKinds = ROW_ORDER.filter((kind) => present.has(kind));
  const showRow = rowKinds.length >= 2;
  // Never on without its highlighted circle
  if (kindFilter && (!showRow || !present.has(kindFilter))) {
    setKindFilter(null);
  }

  const shown = kindFilter
    ? withPhotos.filter((m) => matchesKind(m, kindFilter))
    : withPhotos;
  const photos = shown.flatMap((m) =>
    (m.photos ?? []).flatMap(({ id, fileName }) =>
      fileName === null
        ? []
        : [{ key: id, momentId: m.id, photo: id, uri: photoUri(fileName) }],
    ),
  );

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Gallery</Text>
      <Text style={styles.tagline}>What you kept.</Text>
      {showRow ? (
        <View testID="gallery-kinds" style={styles.kinds}>
          <KindChips
            kinds={rowKinds}
            selected={kindFilter ?? undefined}
            onChange={(kind) => setKindFilter(kind ?? null)}
            labelOf={photosLabel}
          />
        </View>
      ) : null}
      <FlatList
        testID="gallery-photos"
        data={photos}
        numColumns={3}
        keyExtractor={(p) => p.key}
        columnWrapperStyle={{ gap: GAP }}
        contentContainerStyle={{ gap: GAP }}
        renderItem={({ item }) => (
          <Pressable
            accessibilityLabel="Open photo"
            onPress={() =>
              router.push({
                pathname: "/moment/[id]",
                params: { id: item.momentId, photo: item.photo },
              })
            }
          >
            <Image
              source={{ uri: item.uri }}
              style={{ width: size, height: size, borderRadius: 6 }}
            />
          </Pressable>
        )}
        ListEmptyComponent={
          <Text style={styles.empty}>Photos you keep will gather here.</Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F6F1E8",
    paddingTop: 72,
    paddingHorizontal: PADDING,
  },
  title: {
    fontFamily: fonts.title,
    fontSize: 32,
    color: "#2B2622",
    paddingHorizontal: 4,
  },
  tagline: {
    fontFamily: fonts.serifItalic,
    fontSize: 16,
    color: "#6B6158",
    marginTop: 4,
    marginBottom: 20,
    paddingHorizontal: 4,
  },
  // The chips bring their own top margin, for the card
  kinds: { marginTop: -24, marginBottom: 16, paddingHorizontal: 4 },
  empty: {
    fontFamily: fonts.serifItalic,
    fontSize: 15,
    color: "#6B6158",
    paddingHorizontal: 4,
  },
});
