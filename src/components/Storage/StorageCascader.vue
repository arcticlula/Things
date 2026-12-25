<template>
  <!-- `value`, `options`, `placeholder` and the update listener fall through to the cascader.
       Wrapped results have uneven heights, which the virtual list can't lay out. -->
  <n-cascader
    check-strategy="all"
    label-field="name"
    value-field="id"
    clearable
    filterable
    :filter="matchesStoragePath"
    :virtual-scroll="!isPhone"
    :filter-menu-props="{ class: 'storage-cascader-results' }"
  />
</template>

<script setup lang="ts">
import { useViewport } from '../../composables/useViewport';
import { matchesStoragePath } from '../../utils/storage.utils';

const { isPhone } = useViewport();
</script>

<style lang="sass">
// Not scoped: the menu is rendered at the end of the page. The drawer is the end of the
// path, so cutting a long one short would hide the part that tells the results apart.
@media (max-width: 767px)
  .storage-cascader-results.n-base-select-menu .n-base-select-option
    height: auto
    min-height: var(--n-option-height)
    padding-top: 6px
    padding-bottom: 6px

    .n-base-select-option__content
      white-space: normal
</style>
