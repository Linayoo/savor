import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, View } from "react-native";
import {
  KIND_LIST,
  kindFilterIcon,
  kindFilterName,
  type KindFilter,
  type MomentKind,
} from "@/kinds";

// The card's kinds by default; the gallery passes the kinds it has photos
// of, the sparkle included, with its own labels (spec 013)
type Props<K extends KindFilter> = {
  kinds?: readonly K[];
  selected?: K;
  onChange: (kind: K | undefined) => void;
  labelOf?: (kind: K) => string;
};

export function KindChips<K extends KindFilter = MomentKind>({
  kinds = KIND_LIST as readonly K[],
  selected,
  onChange,
  labelOf = kindFilterName,
}: Props<K>) {
  return (
    <View style={styles.row}>
      {kinds.map((kind) => {
        const isSelected = kind === selected;
        return (
          <Pressable
            key={kind}
            onPress={() => onChange(isSelected ? undefined : kind)}
            style={[styles.chip, isSelected && styles.chipSelected]}
            accessibilityRole="button"
            accessibilityLabel={labelOf(kind)}
            accessibilityState={{ selected: isSelected }}
          >
            <Ionicons
              name={kindFilterIcon(kind)}
              size={18}
              color={isSelected ? "#A5532F" : "#6B6158"}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  chip: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E6DCCB",
    alignItems: "center",
    justifyContent: "center",
  },
  chipSelected: { backgroundColor: "#EFE3D2", borderColor: "#A5532F" },
});
