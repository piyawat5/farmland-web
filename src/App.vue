<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { navRoutes } from '@/router'
import { useSystemStore } from '@/stores/system'
import { useUiStore } from '@/stores/ui'

const drawer = ref(true)
const systemStore = useSystemStore()
const ui = useUiStore()

onMounted(() => systemStore.load())
</script>

<template>
  <v-app>
    <v-app-bar color="primary" flat>
      <v-app-bar-nav-icon @click="drawer = !drawer" />
      <v-app-bar-title>🦀 ฟาร์มปูคอนโด</v-app-bar-title>
      <v-spacer />
      <v-select
        v-if="systemStore.systems.length"
        v-model="systemStore.activeId"
        :items="systemStore.systems"
        item-title="name"
        item-value="id"
        density="compact"
        variant="solo-filled"
        flat
        hide-details
        prepend-inner-icon="mdi-fishbowl-outline"
        class="system-select me-2"
      />
    </v-app-bar>

    <v-navigation-drawer v-model="drawer">
      <v-list nav>
        <v-list-item
          v-for="r in navRoutes"
          :key="r.name as string"
          :to="r.path"
          :prepend-icon="(r.meta?.icon as string)"
          :title="(r.meta?.title as string)"
          color="primary"
        />
      </v-list>
    </v-navigation-drawer>

    <v-main class="bg-background">
      <v-container fluid class="pa-4 pa-md-6">
        <router-view />
      </v-container>
    </v-main>

    <!-- toast กลาง — แจ้งเตือน error/success ให้เห็นชัด -->
    <v-snackbar v-model="ui.show" :color="ui.color" location="top right" timeout="4000">
      {{ ui.text }}
      <template #actions>
        <v-btn icon="mdi-close" size="small" variant="text" @click="ui.show = false" />
      </template>
    </v-snackbar>
  </v-app>
</template>

<style scoped>
.system-select {
  max-width: 240px;
}
</style>
