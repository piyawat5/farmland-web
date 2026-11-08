<script setup lang="ts">
// overlay กลางสำหรับซูมรูป — mount ครั้งเดียวใน App.vue (ข้อ 1)
import { useImageZoom } from '@/lib/imageZoom'

const { zoomSrc, closeZoom } = useImageZoom()
</script>

<template>
  <v-dialog
    :model-value="zoomSrc != null"
    max-width="900"
    @update:model-value="closeZoom"
  >
    <div class="zoom-wrap" @click="closeZoom">
      <v-btn
        icon="mdi-close"
        variant="flat"
        color="white"
        size="small"
        class="zoom-close"
        @click.stop="closeZoom"
      />
      <img v-if="zoomSrc" :src="zoomSrc" class="zoom-img" alt="รูปขยาย" @click.stop />
    </div>
  </v-dialog>
</template>

<style scoped>
.zoom-wrap {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: zoom-out;
}
.zoom-img {
  max-width: 100%;
  max-height: 88vh;
  object-fit: contain;
  border-radius: 8px;
  box-shadow: 0 6px 30px rgba(0, 0, 0, 0.5);
  cursor: default;
}
.zoom-close {
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 2;
}
</style>
