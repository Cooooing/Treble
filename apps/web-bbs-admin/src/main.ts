import { createApp } from "vue";
import { createPinia } from "pinia";
import "@vean/ui/styles.css";
import "uno.css";
import "@/styles/main.css";
import App from "@/app/App.vue";
import { router } from "@/router";
import { setupI18n } from "@/locales";

const app = createApp(App);

app.use(createPinia());
setupI18n(app);
app.use(router);
app.mount("#app");
