<script lang="ts" setup>
import { computed, onBeforeUnmount, reactive, ref } from "vue";
import { navigate } from "vike/client/router";
import { message } from "@/components/feedback/message";
import { completePasswordReset, startPasswordReset, type PasswordResetIdentifier } from "@/services/auth";
import AppLink from "@/components/ui/AppLink.vue";
import Icon from "@/components/ui/Icon.vue";
import "vditor/dist/index.css";

type IdentifierType = "email" | "phone";

const identifierType = ref<IdentifierType>("email");
const identifier = ref("");
const verificationCode = ref("");
const password = ref("");
const confirmation = ref("");
const totpCode = ref("");
const step = ref<1 | 2>(1);
const loading = ref(false);
const resendAfter = ref(0);
const fieldErrors = reactive({ identifier: "", code: "", password: "", confirmation: "" });
let resendTimer: ReturnType<typeof setInterval> | undefined;

const identifierLabel = computed(() => (identifierType.value === "email" ? "邮箱" : "手机号"));
const identifierValue = computed(() =>
  identifierType.value === "email" ? identifier.value.trim().toLowerCase() : identifier.value.trim(),
);

function passwordResetIdentifier(): PasswordResetIdentifier {
  return identifierType.value === "email" ? { email: identifierValue.value } : { phone: identifierValue.value };
}

function validateIdentifier() {
  if (identifierType.value === "email") {
    return /^[^\s@]+@[^\s@]+$/.test(identifierValue.value) && Array.from(identifierValue.value).length <= 254
      ? ""
      : "请输入正确的邮箱。";
  }
  return /^1[3-9]\d{9}$/.test(identifierValue.value) ? "" : "请输入正确的 11 位中国大陆手机号。";
}

function validateCode() {
  return /^[A-Za-z0-9]{6}$/.test(verificationCode.value.trim()) ? "" : "请输入 6 位字母或数字。";
}

function validatePassword() {
  if (
    password.value.length < 6 ||
    password.value.length > 64 ||
    !/^[!-~]+$/.test(password.value) ||
    !/[A-Za-z]/.test(password.value) ||
    !/[0-9]/.test(password.value)
  ) {
    return "密码需 6–64 位可见 ASCII 字符，且含字母和数字。";
  }
  return "";
}

function validateConfirmation() {
  if (!confirmation.value) return "请再次输入密码。";
  return password.value === confirmation.value ? "" : "两次密码不一致。";
}

function validateField(field: keyof typeof fieldErrors) {
  const validators = {
    identifier: validateIdentifier,
    code: validateCode,
    password: validatePassword,
    confirmation: validateConfirmation,
  };
  fieldErrors[field] = validators[field]();
  return fieldErrors[field];
}

function startResendCountdown(seconds = 60) {
  resendAfter.value = seconds;
  if (resendTimer) clearInterval(resendTimer);
  resendTimer = setInterval(() => {
    resendAfter.value -= 1;
    if (resendAfter.value <= 0 && resendTimer) {
      clearInterval(resendTimer);
      resendTimer = undefined;
    }
  }, 1000);
}

function selectIdentifierType(type: IdentifierType) {
  if (loading.value || identifierType.value === type) return;
  identifierType.value = type;
  identifier.value = "";
  fieldErrors.identifier = "";
}

async function sendCode() {
  const validationError = validateField("identifier");
  if (validationError) return void message.warning(validationError);

  loading.value = true;
  try {
    await startPasswordReset(passwordResetIdentifier());
    step.value = 2;
    verificationCode.value = "";
    startResendCountdown();
    message.success(`如该${identifierLabel.value}已绑定账号，验证码已发送。`);
  } catch (cause) {
    message.error(cause instanceof Error ? cause.message : "验证码发送失败，请稍后重试。");
  } finally {
    loading.value = false;
  }
}

async function resetPassword() {
  const validationError = validateField("code") || validateField("password") || validateField("confirmation");
  if (validationError) return void message.warning(validationError);

  loading.value = true;
  try {
    await completePasswordReset(
      passwordResetIdentifier(),
      verificationCode.value.trim().toUpperCase(),
      password.value,
      totpCode.value.trim(),
    );
    message.success("密码已重置，请使用新密码登录。");
    await navigate("/login");
  } catch (cause) {
    const errorMessage = cause instanceof Error ? cause.message : "密码重置失败，请检查验证码后重试。";
    if (/totp/i.test(errorMessage)) {
      message.error("两步验证验证码无效。本次找回验证码已失效，请重新获取验证码后再试。");
    } else {
      message.error(errorMessage);
    }
  } finally {
    loading.value = false;
  }
}

function returnToIdentifier() {
  if (loading.value) return;
  step.value = 1;
  verificationCode.value = "";
  password.value = "";
  confirmation.value = "";
  totpCode.value = "";
  fieldErrors.code = "";
  fieldErrors.password = "";
  fieldErrors.confirmation = "";
}

onBeforeUnmount(() => {
  if (resendTimer) clearInterval(resendTimer);
});
</script>

<template>
  <div class="main">
    <div class="wrapper verify">
      <div class="verify-wrap">
        <form class="form" novalidate @submit.prevent="step === 1 ? sendCode() : resetPassword()">
          <h2 class="verify__title">找回密码</h2>
          <p class="verify__subtitle">验证已绑定的联系方式后设置新密码</p>
          <p class="step-indicator" aria-live="polite">第 {{ step }} 步，共 2 步</p>

          <template v-if="step === 1">
            <fieldset :disabled="loading" class="identifier-type">
              <legend class="sr-only">选择找回方式</legend>
              <button
                :aria-pressed="identifierType === 'email'"
                :class="{ 'identifier-type__option--active': identifierType === 'email' }"
                class="identifier-type__option"
                type="button"
                @click="selectIdentifierType('email')"
              >
                邮箱
              </button>
              <button
                :aria-pressed="identifierType === 'phone'"
                :class="{ 'identifier-type__option--active': identifierType === 'phone' }"
                class="identifier-type__option"
                type="button"
                @click="selectIdentifierType('phone')"
              >
                手机号
              </button>
            </fieldset>
            <div :class="{ 'input-field--invalid': fieldErrors.identifier }" class="input-field">
              <div class="input-wrap">
                <Icon :name="identifierType === 'email' ? 'email' : 'userrole'" />
                <label class="sr-only" for="password-reset-identifier">{{ identifierLabel }}</label>
                <input
                  id="password-reset-identifier"
                  v-model="identifier"
                  :aria-describedby="fieldErrors.identifier ? 'password-reset-identifier-error' : undefined"
                  :aria-invalid="Boolean(fieldErrors.identifier)"
                  :autocomplete="identifierType === 'email' ? 'email' : 'tel'"
                  :disabled="loading"
                  :inputmode="identifierType === 'email' ? 'email' : 'tel'"
                  :name="identifierType"
                  :placeholder="identifierType === 'email' ? '已绑定的邮箱' : '已绑定的手机号'"
                  required
                  :type="identifierType === 'email' ? 'email' : 'tel'"
                  @blur="validateField('identifier')"
                />
              </div>
              <p v-if="fieldErrors.identifier" id="password-reset-identifier-error" class="field-error" role="alert">
                {{ fieldErrors.identifier }}
              </p>
            </div>
            <button :disabled="loading" class="verify__action verify__action--primary" type="submit">
              {{ loading ? "正在发送..." : "获取验证码" }}
            </button>
          </template>

          <template v-else>
            <p class="tip">请填写发送至 {{ identifierValue }} 的验证码。</p>
            <div :class="{ 'input-field--invalid': fieldErrors.code }" class="input-field">
              <div class="input-wrap">
                <Icon name="email" />
                <label class="sr-only" for="password-reset-code">验证码</label>
                <input
                  id="password-reset-code"
                  v-model="verificationCode"
                  :aria-describedby="fieldErrors.code ? 'password-reset-code-error' : undefined"
                  :aria-invalid="Boolean(fieldErrors.code)"
                  :disabled="loading"
                  autocomplete="one-time-code"
                  inputmode="text"
                  maxlength="6"
                  name="verification-code"
                  placeholder="6 位验证码"
                  required
                  type="text"
                  @blur="validateField('code')"
                />
              </div>
              <p v-if="fieldErrors.code" id="password-reset-code-error" class="field-error" role="alert">
                {{ fieldErrors.code }}
              </p>
            </div>
            <div :class="{ 'input-field--invalid': fieldErrors.password }" class="input-field">
              <div class="input-wrap">
                <Icon name="locked" />
                <label class="sr-only" for="password-reset-password">新密码</label>
                <input
                  id="password-reset-password"
                  v-model="password"
                  :aria-describedby="fieldErrors.password ? 'password-reset-password-error' : undefined"
                  :aria-invalid="Boolean(fieldErrors.password)"
                  :disabled="loading"
                  autocomplete="new-password"
                  maxlength="64"
                  minlength="6"
                  name="new-password"
                  placeholder="新密码（6–64 位）"
                  required
                  type="password"
                  @blur="validateField('password')"
                />
              </div>
              <p v-if="fieldErrors.password" id="password-reset-password-error" class="field-error" role="alert">
                {{ fieldErrors.password }}
              </p>
            </div>
            <div :class="{ 'input-field--invalid': fieldErrors.confirmation }" class="input-field">
              <div class="input-wrap">
                <Icon name="locked" />
                <label class="sr-only" for="password-reset-confirmation">确认新密码</label>
                <input
                  id="password-reset-confirmation"
                  v-model="confirmation"
                  :aria-describedby="fieldErrors.confirmation ? 'password-reset-confirmation-error' : undefined"
                  :aria-invalid="Boolean(fieldErrors.confirmation)"
                  :disabled="loading"
                  autocomplete="new-password"
                  maxlength="64"
                  minlength="6"
                  placeholder="再次输入新密码"
                  required
                  type="password"
                  @blur="validateField('confirmation')"
                />
              </div>
              <p
                v-if="fieldErrors.confirmation"
                id="password-reset-confirmation-error"
                class="field-error"
                role="alert"
              >
                {{ fieldErrors.confirmation }}
              </p>
            </div>
            <div class="input-field">
              <div class="input-wrap">
                <Icon name="locked" />
                <label class="sr-only" for="password-reset-totp">两步验证验证码</label>
                <input
                  id="password-reset-totp"
                  v-model="totpCode"
                  :disabled="loading"
                  autocomplete="one-time-code"
                  inputmode="numeric"
                  maxlength="8"
                  name="totp-code"
                  placeholder="两步验证验证码（如已启用）"
                  type="text"
                />
              </div>
            </div>
            <p class="tip">若账号启用了两步验证，请同时填写验证器中的当前验证码。</p>
            <button :disabled="loading" class="verify__action verify__action--primary" type="submit">
              {{ loading ? "正在重置..." : "重置密码" }}
            </button>
            <button
              :disabled="loading"
              class="verify__action verify__action--secondary"
              type="button"
              @click="returnToIdentifier"
            >
              返回修改联系方式
            </button>
            <button
              :disabled="loading || resendAfter > 0"
              class="verify__action verify__action--secondary"
              type="button"
              @click="sendCode"
            >
              {{ resendAfter > 0 ? `${resendAfter} 秒后可重发` : "重新获取验证码" }}
            </button>
          </template>
          <AppLink class="verify__action verify__action--secondary" href="/login">返回登录</AppLink>
        </form>
      </div>
      <aside aria-labelledby="password-reset-help-title" class="intro community-welcome vditor-reset">
        <h2 id="password-reset-help-title">保护你的账号</h2>
        <p>找回密码后，所有已登录设备将退出登录。请使用新的强密码，并避免与其他网站重复使用。</p>
        <p>若无法访问已绑定的邮箱或手机号，请先恢复该联系方式后再进行找回。</p>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.verify .input-field {
  margin-top: 10px;
}

.verify .input-field .input-wrap {
  margin: 0;
}

.verify .input-field .input-wrap input[type="tel"] {
  width: 100%;
  height: 33px;
  margin: 10px 0;
  padding-left: 36px;
  border: 1px solid #e0e0e0;
  background-color: var(--background-color);
  box-sizing: border-box;
}

.verify .input-field--invalid .input-wrap {
  border-color: #d9534f;
}

.verify .field-error {
  margin: 3px 0 0;
  color: #d9534f;
  font-size: 12px;
  line-height: 1.35;
}

.verify .tip,
.verify .step-indicator {
  margin: 10px 0 0;
  color: var(--text-fade-color);
  font-size: 12px;
  line-height: 1.5;
}

.verify .step-indicator {
  margin-top: -8px;
  text-align: center;
}

.verify .identifier-type {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin: 10px 0 0;
  padding: 0;
  border: 0;
}

.verify .identifier-type__option {
  min-height: 36px;
  border: 1px solid #d1d5da;
  border-radius: 3px;
  background: var(--background-color);
  color: var(--text-fade-color);
  cursor: pointer;
}

.verify .identifier-type__option--active {
  border-color: #60b044;
  background: #f1faee;
  color: #3f7e2d;
}

.verify .identifier-type__option:focus-visible {
  outline: 2px solid #e59230;
  outline-offset: 2px;
}

.verify .identifier-type:disabled .identifier-type__option {
  cursor: not-allowed;
  opacity: 0.55;
}

html[data-theme="dark"] .verify .identifier-type__option {
  border-color: #586069;
  background: #2f363d;
  color: #d1d5da;
}

html[data-theme="dark"] .verify .identifier-type__option--active {
  border-color: #2ea043;
  background: #203428;
  color: #7ee787;
}

html[data-theme="dark"] .verify .input-field .input-wrap input[type="tel"] {
  border-color: transparent;
  background-color: transparent;
  color: var(--color-text);
}
</style>
