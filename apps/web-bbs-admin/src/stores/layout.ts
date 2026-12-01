import { ref } from "vue";
import { defineStore } from "pinia";

export const useLayoutStore = defineStore("layout", () => {
  const sidebarOpen = ref(true);
  const mobileOpen = ref(false);
  function setSidebarOpen(value: boolean) {
    sidebarOpen.value = value;
  }
  function setMobileOpen(value: boolean) {
    mobileOpen.value = value;
  }
  return { sidebarOpen, mobileOpen, setSidebarOpen, setMobileOpen };
});
