import { defineStore, storeToRefs } from 'pinia';
import { ref } from 'vue';
import { getBoxColors, addBoxColor } from '../services/storage.service';
import { getTagGroups, addTagGroup, deleteTagGroup, editTagGroup as updateTagGroupInService } from '../services/tag.service';
import { useUserStore } from './user';
import { ITagGroup } from '../models/tag.model';

export const useMiscStore = defineStore('miscStore', () => {
    const { userId } = storeToRefs(useUserStore());
    const boxColors = ref<string[]>([]);
    const tagGroups = ref<ITagGroup[]>([]);

    async function loadBoxColors() {
        if (!userId.value) return;
        boxColors.value = await getBoxColors(userId.value);
    }

    async function saveBoxColor(color: string) {
        if (!userId.value) return;
        await addBoxColor(userId.value, color);
        await loadBoxColors();
    }

    async function loadTagGroups() {
        if (!userId.value) return;
        tagGroups.value = await getTagGroups(userId.value);
    }

    async function createTagGroup(group: ITagGroup) {
        if (!userId.value) return;
        await addTagGroup(userId.value, group);
        await loadTagGroups();
    }

    async function updateTagGroup(oldGroupName: string, newGroup: ITagGroup) {
        if (!userId.value) return;
        await updateTagGroupInService(userId.value, oldGroupName, newGroup);
        await loadTagGroups();
    }

    async function removeTagGroup(groupName: string) {
        if (!userId.value) return;
        await deleteTagGroup(userId.value, groupName);
        await loadTagGroups();
    }

    return {
        boxColors,
        tagGroups,
        loadBoxColors,
        saveBoxColor,
        loadTagGroups,
        createTagGroup,
        updateTagGroup,
        removeTagGroup,
        $reset: () => {
            boxColors.value = [];
            tagGroups.value = [];
        }
    };
});
