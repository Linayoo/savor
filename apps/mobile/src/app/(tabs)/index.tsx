import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { fonts } from "@/theme";
import * as ImagePicker from "expo-image-picker";
import { useRef, useState } from "react";
import {
  ActionSheetIOS,
  Alert,
  FlatList,
  Image,
  InputAccessoryView,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  View,
} from "react-native";
import { MAX_PHOTOS_PER_MOMENT } from "@savor/shared";
import { useAccountDeleted, useSignedInEmail } from "@/account";
import { KindChips } from "@/components/kind-chips";
import {
  kindFilterIcon,
  kindFilterMoments,
  kindFilterName,
  kindFilterOf,
  kindIcon,
  matchesKind,
  momentLine,
  type KindFilter,
  type MomentKind,
} from "@/kinds";
import { normalizeMomentText } from "@/moment-text";
import { photoUri, useMoments, type Moment } from "../../moments";
import { useSync } from "../../sync-provider";

// A photo waiting in the card. Library photos carry the picker's asset id,
// so picking one again doesn't add it twice; camera photos have none. It's
// preparing until its thumbnail has loaded, or failed if it can't (spec 011).
type DraftPhoto = {
  uri: string;
  assetId: string | null;
  state: "preparing" | "ready" | "failed";
};

// The iOS bar above the keyboard with a single Done
const doneBarId = "moment-done-bar";

// After an account was deleted and cleared from this phone (spec 010)
const deletedLine = {
  here: "Your account and moments were deleted.",
  elsewhere: "This account was deleted.",
};

export default function Index() {
  const { moments, addMoment, updateMoment, deleteMoment } = useMoments();
  const [draft, setDraft] = useState("");
  const [draftPhotos, setDraftPhotos] = useState<DraftPhoto[]>([]);
  // The picker or the camera is open, or still preparing what was picked
  const [picking, setPicking] = useState(false);
  const [pickFailed, setPickFailed] = useState(false);
  const [draftKind, setDraftKind] = useState<MomentKind | undefined>();
  const [editingId, setEditingId] = useState<string | null>(null);
  const inputRef = useRef<TextInputInstance>(null);
  // A new field after each Keep, Save or Cancel: it starts at its empty
  // height (#5), and a late change from the old one, such as iOS committing
  // an autocorrection as it loses focus, can't bring the text back (#4)
  const [field, setField] = useState(0);
  const currentField = useRef(field);
  const nextField = () => setField(++currentField.current);
  const timelineRef = useRef<FlatList<Moment>>(null);
  const sync = useSync();
  const deleted = useAccountDeleted();
  const email = useSignedInEmail();
  const [refreshing, setRefreshing] = useState(false);
  // One kind at a time, in this screen only: gone on restart (spec 013)
  const [kindFilter, setKindFilter] = useState<KindFilter | null>(null);
  const shown = kindFilter
    ? moments.filter((m) => matchesKind(m, kindFilter))
    : moments;
  // Nothing left of the kind, after an edit, a delete or a sync: show all
  if (kindFilter && shown.length === 0) setKindFilter(null);

  const filterBy = (filter: KindFilter | null) => {
    setKindFilter(filter);
    timelineRef.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const refresh = async () => {
    setRefreshing(true);
    await sync.syncNow();
    setRefreshing(false);
  };

  const addPhotos = (assets: ImagePicker.ImagePickerAsset[]) =>
    setDraftPhotos((prev) => {
      const inDraft = new Set(prev.map((p) => p.assetId).filter(Boolean));
      const added = assets
        .filter((a) => !a.assetId || !inDraft.has(a.assetId))
        .map((a) => ({
          uri: a.uri,
          assetId: a.assetId ?? null,
          state: "preparing" as const,
        }));
      // The server keeps at most this many per moment (spec 009)
      return [...prev, ...added].slice(0, MAX_PHOTOS_PER_MOMENT);
    });

  const setPhotoState = (uri: string, state: DraftPhoto["state"]) =>
    setDraftPhotos((prev) =>
      prev.map((p) =>
        p.uri === uri && p.state === "preparing" ? { ...p, state } : p,
      ),
    );

  const roomLeft = MAX_PHOTOS_PER_MOMENT - draftPhotos.length;
  const preparing = picking || draftPhotos.some((p) => p.state === "preparing");

  const pick = async (launch: () => Promise<ImagePicker.ImagePickerResult>) => {
    setPickFailed(false);
    setPicking(true);
    try {
      const result = await launch();
      if (!result.canceled) addPhotos(result.assets);
    } catch {
      setPickFailed(true);
    } finally {
      setPicking(false);
    }
  };

  const takePhoto = async () => {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) return;
    // No original file: the camera encodes its photo
    await pick(() =>
      ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 }),
    );
  };

  // The originals, as they are: re-encoding each one first took most of the
  // wait after picking (spec 011)
  const choosePhotos = () =>
    pick(() =>
      ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        selectionLimit: roomLeft,
        quality: 1,
      }),
    );

  const openPhotoOptions = () => {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ["Cancel", "Take photo", "Choose from library"],
          cancelButtonIndex: 0,
        },
        (i) => {
          if (i === 1) takePhoto();
          if (i === 2) choosePhotos();
        },
      );
    } else {
      Alert.alert("Add photos", undefined, [
        { text: "Take photo", onPress: takePhoto },
        { text: "Choose from library", onPress: choosePhotos },
        { text: "Cancel", style: "cancel" },
      ]);
    }
  };

  const startEdit = (moment: Moment) => {
    setEditingId(moment.id);
    setDraft(moment.text);
    setDraftPhotos([]);
    setDraftKind(moment.kind);
    inputRef.current?.focus();
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft("");
    setDraftKind(undefined);
    nextField();
  };

  const keep = () => {
    // Whitespace alone counts as empty (#6)
    const text = normalizeMomentText(draft);

    if (editingId) {
      const moment = moments.find((m) => m.id === editingId);
      if (!text && !moment?.photos?.length) return; // don't leave an empty moment
      updateMoment(editingId, text, draftKind);
      cancelEdit();
      Keyboard.dismiss();
      return;
    }

    // Photos that couldn't load are left out (spec 011)
    const photos = draftPhotos.filter((p) => p.state === "ready");
    if (!text && photos.length === 0) return;
    try {
      addMoment(
        text,
        photos.map((p) => p.uri),
        draftKind,
      );
      setDraft("");
      setDraftPhotos([]);
      setPickFailed(false);
      setDraftKind(undefined);
      nextField();
      // The moment just kept is always shown (spec 013)
      if (kindFilter && kindFilterOf({ kind: draftKind }) !== kindFilter) {
        setKindFilter(null);
      }
      // The new moment is first; show it without the keyboard over it
      Keyboard.dismiss();
      timelineRef.current?.scrollToOffset({ offset: 0, animated: true });
    } catch (e) {
      Alert.alert("Couldn't save the photos", String(e));
    }
  };

  const confirmDelete = (moment: Moment) => {
    Alert.alert("Delete moment?", "This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => deleteMoment(moment.id),
      },
    ]);
  };

  const openMomentMenu = (moment: Moment) => {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ["Cancel", "Edit moment", "Delete moment"],
          cancelButtonIndex: 0,
          destructiveButtonIndex: 2,
        },
        (i) => {
          if (i === 1) startEdit(moment);
          if (i === 2) confirmDelete(moment);
        },
      );
    } else {
      Alert.alert("Moment", undefined, [
        { text: "Edit moment", onPress: () => startEdit(moment) },
        {
          text: "Delete moment",
          style: "destructive",
          onPress: () => confirmDelete(moment),
        },
        { text: "Cancel", style: "cancel" },
      ]);
    }
  };

  return (
    // Keeps the card above the keyboard; the timeline gives up its space
    // first, then the text field shrinks (#3)
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Pressable onPress={Keyboard.dismiss} accessible={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Savor</Text>
          <Pressable
            onPress={() => router.push("/account")}
            style={styles.accountButton}
            accessibilityRole="button"
            accessibilityLabel={
              email ? "Account, signed in" : "Account, signed out"
            }
          >
            {/* Signed in, the email's first letter (spec 005) */}
            {email ? (
              <View testID="account-initial" style={styles.initial}>
                <Text style={styles.initialText}>
                  {Array.from(email)[0].toUpperCase()}
                </Text>
              </View>
            ) : (
              <Ionicons
                name="person-circle-outline"
                size={26}
                color="#6B6158"
              />
            )}
          </Pressable>
        </View>
        <Text style={styles.tagline}>Notice what makes you feel alive.</Text>
        {deleted ? (
          <Text style={styles.deletedLine}>{deletedLine[deleted]}</Text>
        ) : null}
      </Pressable>

      <Pressable
        testID="card"
        onPress={Keyboard.dismiss}
        accessible={false}
        style={styles.card}
      >
        <TextInput
          key={field}
          ref={inputRef}
          value={draft}
          onChangeText={(text) => {
            if (field === currentField.current) setDraft(text);
          }}
          placeholder="What moved you just now?"
          placeholderTextColor="#7A6F64"
          multiline
          inputAccessoryViewID={doneBarId}
          style={styles.input}
        />

        {(draftPhotos.length > 0 || picking) && (
          <ScrollView horizontal style={styles.thumbRow}>
            {draftPhotos.map(({ uri, state }) => (
              <Pressable
                key={uri}
                accessibilityLabel={
                  state === "failed"
                    ? "Photo couldn't load. Remove photo"
                    : "Remove photo"
                }
                onPress={() =>
                  setDraftPhotos((p) => p.filter((d) => d.uri !== uri))
                }
                style={styles.tile}
              >
                {state === "failed" ? (
                  <Text style={styles.tileText}>
                    Couldn&apos;t load this photo
                  </Text>
                ) : (
                  <Image
                    testID="draft-thumbnail"
                    source={{ uri }}
                    style={styles.thumb}
                    onLoad={() => setPhotoState(uri, "ready")}
                    onError={() => setPhotoState(uri, "failed")}
                  />
                )}
              </Pressable>
            ))}
            {picking ? (
              <View
                accessible
                accessibilityLabel="Preparing photos"
                style={styles.tile}
              >
                <Text style={styles.tileText}>Preparing photos…</Text>
              </View>
            ) : null}
          </ScrollView>
        )}

        {roomLeft === 0 && (
          <Text style={styles.note}>
            A moment holds up to {MAX_PHOTOS_PER_MOMENT} photos.
          </Text>
        )}

        <KindChips selected={draftKind} onChange={setDraftKind} />

        <View style={styles.actions}>
          {editingId ? (
            <Pressable onPress={cancelEdit} style={styles.textButton}>
              <Text style={styles.textButtonText}>Cancel</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={openPhotoOptions}
              disabled={roomLeft === 0 || preparing}
              style={[
                styles.iconButton,
                (roomLeft === 0 || preparing) && styles.disabled,
              ]}
              accessibilityLabel="Add photos"
            >
              <Ionicons name="camera-outline" size={22} color="#6B6158" />
            </Pressable>
          )}
          <Pressable
            onPress={keep}
            disabled={preparing}
            accessibilityRole="button"
            accessibilityState={{ disabled: preparing }}
            style={[styles.button, preparing && styles.disabled]}
          >
            <Text style={styles.buttonText}>{editingId ? "Save" : "Keep"}</Text>
          </Pressable>
        </View>
      </Pressable>

      {pickFailed ? (
        <Text style={styles.pickFailed}>
          Couldn&apos;t add the photos. Try again.
        </Text>
      ) : null}

      {kindFilter ? (
        <Pressable
          testID="kind-filter-line"
          onPress={() => filterBy(null)}
          accessibilityRole="button"
          accessibilityLabel={`Showing ${kindFilterMoments(kindFilter)}. Show all`}
          style={styles.filterLine}
        >
          <Ionicons
            name={kindFilterIcon(kindFilter)}
            size={16}
            color="#8A5A3C"
          />
          <Text style={styles.filterName}>{kindFilterName(kindFilter)}</Text>
          <Text style={styles.showAll}>Show all</Text>
        </Pressable>
      ) : null}

      <FlatList
        ref={timelineRef}
        data={shown}
        keyExtractor={(m) => m.id}
        testID="timeline"
        style={styles.timeline}
        keyboardDismissMode="on-drag"
        refreshControl={
          sync.status ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor="#A5532F"
            />
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            testID={`moment-${item.id}`}
            style={styles.moment}
            onLongPress={() => openMomentMenu(item)}
          >
            <Pressable
              testID="kind-circle"
              onPress={() => filterBy(kindFilter ? null : kindFilterOf(item))}
              onLongPress={() => openMomentMenu(item)}
              hitSlop={2}
              accessibilityRole="button"
              accessibilityLabel={
                kindFilter
                  ? "Show all moments"
                  : `Show only ${kindFilterMoments(kindFilterOf(item))}`
              }
              style={styles.kindIcon}
            >
              <Ionicons name={kindIcon(item)} size={20} color="#8A5A3C" />
            </Pressable>
            <View style={styles.momentBody}>
              <Text style={styles.date}>{momentLine(item)}</Text>
              {item.text ? <Text style={styles.text}>{item.text}</Text> : null}
              {item.photos?.length ? (
                <View style={styles.photoRow}>
                  {item.photos.map((p) =>
                    // Still on its way from another device
                    p.fileName === null ? (
                      <View
                        key={p.id}
                        style={[styles.photo, styles.photoOnItsWay]}
                        accessibilityLabel="Photo on its way"
                      />
                    ) : (
                      <Pressable
                        key={p.id}
                        accessibilityLabel="Open photo"
                        onPress={() =>
                          router.push({
                            pathname: "/moment/[id]",
                            params: { id: item.id, photo: p.id },
                          })
                        }
                      >
                        <Image
                          source={{ uri: photoUri(p.fileName) }}
                          style={styles.photo}
                        />
                      </Pressable>
                    ),
                  )}
                </View>
              ) : null}
            </View>
          </Pressable>
        )}
      />

      {Platform.OS === "ios" && (
        <InputAccessoryView nativeID={doneBarId}>
          <View testID="done-bar" style={styles.doneBar}>
            <Pressable
              onPress={Keyboard.dismiss}
              style={styles.doneButton}
              accessibilityRole="button"
            >
              <Text style={styles.doneText}>Done</Text>
            </Pressable>
          </View>
        </InputAccessoryView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F6F1E8",
    paddingTop: 72,
    paddingHorizontal: 20,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: { fontFamily: fonts.title, fontSize: 32, color: "#2B2622" },
  accountButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -10,
  },
  initial: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#EFE3D2",
    alignItems: "center",
    justifyContent: "center",
  },
  initialText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    lineHeight: 16,
    color: "#8A5A3C",
  },
  tagline: {
    fontFamily: fonts.serifItalic,
    fontSize: 16,
    color: "#6B6158",
    marginTop: 4,
    marginBottom: 20,
  },
  card: {
    backgroundColor: "#FFFCF6",
    borderColor: "#E6DCCB",
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    flexShrink: 1,
  },
  // About five lines, then the text scrolls inside the field
  input: {
    fontFamily: fonts.serif,
    fontSize: 18,
    color: "#2B2622",
    minHeight: 60,
    maxHeight: 140,
    flexShrink: 1,
  },
  deletedLine: {
    fontFamily: fonts.serifItalic,
    fontSize: 15,
    color: "#6B6158",
    marginTop: -8,
    marginBottom: 16,
  },
  thumbRow: { marginTop: 12 },
  // A draft photo, or its placeholder while it's preparing (spec 011)
  tile: {
    width: 64,
    height: 64,
    borderRadius: 8,
    marginRight: 6,
    overflow: "hidden",
    justifyContent: "center",
    backgroundColor: "#EFE3D2",
  },
  thumb: { width: 64, height: 64 },
  tileText: {
    fontFamily: fonts.body,
    fontSize: 11,
    lineHeight: 14,
    color: "#6B6158",
    textAlign: "center",
    paddingHorizontal: 4,
  },
  pickFailed: {
    fontFamily: fonts.serifItalic,
    fontSize: 14,
    color: "#6B6158",
    marginTop: -8,
    marginBottom: 12,
  },
  note: {
    fontFamily: fonts.serifItalic,
    fontSize: 14,
    color: "#6B6158",
    marginTop: 8,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E6DCCB",
    backgroundColor: "#F6F1E8",
    alignItems: "center",
    justifyContent: "center",
  },
  button: {
    backgroundColor: "#A5532F",
    borderRadius: 22,
    paddingVertical: 12,
    paddingHorizontal: 22,
  },
  disabled: { opacity: 0.4 },
  timeline: { flex: 1 },
  doneBar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    backgroundColor: "#FFFCF6",
    borderTopColor: "#E6DCCB",
    borderTopWidth: 1,
  },
  doneButton: { height: 44, justifyContent: "center", paddingHorizontal: 20 },
  doneText: { fontFamily: fonts.bodyMedium, fontSize: 16, color: "#A5532F" },
  buttonText: { fontFamily: fonts.bodyMedium, color: "#FFFCF6", fontSize: 15 },
  moment: {
    flexDirection: "row",
    gap: 14,
    paddingVertical: 16,
    borderBottomColor: "#E6DCCB",
    borderBottomWidth: 1,
  },
  kindIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#EFE3D2",
    alignItems: "center",
    justifyContent: "center",
  },
  momentBody: { flex: 1 },
  filterLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    marginTop: -12,
  },
  filterName: {
    fontFamily: fonts.serifItalic,
    fontSize: 15,
    color: "#6B6158",
  },
  showAll: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: "#A5532F",
    marginLeft: "auto",
  },
  date: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: "#6B6158",
    marginBottom: 4,
  },
  text: {
    fontFamily: fonts.serif,
    fontSize: 16,
    lineHeight: 24,
    color: "#2B2622",
  },
  textButton: { height: 44, justifyContent: "center", paddingHorizontal: 4 },
  textButtonText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: "#6B6158",
  },
  photoRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  photo: { width: 88, height: 88, borderRadius: 10 },
  photoOnItsWay: { backgroundColor: "#EFE3D2" },
});
