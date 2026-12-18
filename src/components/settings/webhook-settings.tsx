import { useState } from "react";
import { App, Button, Input, InputNumber, Popconfirm, Radio, Switch, Tooltip } from "antd";
import { CopyOutlined, ReloadOutlined } from "@ant-design/icons";
import type { WebhookHost } from "@shared/types";
import { useSettingsStore } from "@/stores/settings-store";
import SettingItem from "./setting-item";

interface WebhookPortInputProps {
  /** 已保存的监听端口 */
  port: number;
  /** 禁用状态 */
  disabled: boolean;
  /** 提交合法端口 */
  onSave: (port: number) => void;
}

/** 监听端口输入框：保存值变化时由 key 重新挂载，以同步外部更新 */
function WebhookPortInput({ port, disabled, onSave }: WebhookPortInputProps) {
  const [draft, setDraft] = useState<number | null>(port);

  /** 提交合法端口，非法时恢复已保存值 */
  const commit = () => {
    const nextPort =
      draft !== null && Number.isInteger(draft) && draft >= 1 && draft <= 65535 ? draft : null;
    if (nextPort === null) {
      setDraft(port);
      return;
    }
    if (nextPort !== port) {
      onSave(nextPort);
    }
    setDraft(nextPort);
  };

  return (
    <InputNumber
      className="w-60!"
      min={1}
      max={65535}
      precision={0}
      controls={false}
      value={draft}
      onChange={setDraft}
      onPressEnter={commit}
      onBlur={commit}
      disabled={disabled}
    />
  );
}

/** Webhook 触发服务设置（开关、监听地址、端口、鉴权 Token） */
export default function WebhookSettings() {
  const { message } = App.useApp();
  const webhookEnabled = useSettingsStore((s) => s.webhookEnabled);
  const setWebhookEnabled = useSettingsStore((s) => s.setWebhookEnabled);
  const webhookHost = useSettingsStore((s) => s.webhookHost);
  const setWebhookHost = useSettingsStore((s) => s.setWebhookHost);
  const webhookPort = useSettingsStore((s) => s.webhookPort);
  const setWebhookPort = useSettingsStore((s) => s.setWebhookPort);
  const webhookToken = useSettingsStore((s) => s.webhookToken);
  const setWebhookToken = useSettingsStore((s) => s.setWebhookToken);

  /** 复制 Token 到剪贴板 */
  const handleCopyToken = async () => {
    await navigator.clipboard.writeText(webhookToken);
    message.success("Token 已复制");
  };

  /** 调用主进程重新生成 Token（旧 Token 立即失效） */
  const handleRegenerate = async () => {
    try {
      const token = await window.ipcRenderer.invoke("webhook:regenerate-token");
      setWebhookToken(token);
      message.success("Token 已重新生成");
    } catch {
      message.error("Token 生成失败");
    }
  };

  /**
   * 开启服务时若 Token 为空则先生成再开启
   *
   * Token 必须由渲染进程发起生成并同步本地 state：若仅依赖主进程在服务启动时兜底生成，
   * 渲染进程本地仍为空值，后续任意设置变更触发的全量持久化会把主进程的 Token 覆盖回空。
   * 先写 Token 再写开关，保证携带 enabled: true 的那次持久化必然已带上新 Token。
   */
  const handleEnable = async (v: boolean) => {
    try {
      if (v && !webhookToken) {
        const token = await window.ipcRenderer.invoke("webhook:regenerate-token");
        setWebhookToken(token);
      }
      setWebhookEnabled(v);
    } catch {
      message.error("开启服务失败");
    }
  };

  return (
    <>
      <SettingItem
        label="Webhook 触发服务"
        tooltip="启动本地 HTTP 服务，收到携带 Token 的请求时触发对应任务（还需在对应任务的设置中开启 Webhook 触发）"
      >
        <Switch checked={webhookEnabled} onChange={handleEnable} />
      </SettingItem>
      <SettingItem
        label="监听地址"
        tooltip={
          <>
            仅本机：仅回环地址可达（frp 等本机转发工具仍可连接），端口不对局域网开放；
            <br />
            局域网：所有网卡可达，局域网设备与本机转发（frp 等）均可连接
          </>
        }
      >
        <Radio.Group
          value={webhookHost}
          onChange={(e) => setWebhookHost(e.target.value as WebhookHost)}
          optionType="button"
          buttonStyle="solid"
          disabled={!webhookEnabled}
        >
          <Radio.Button value="127.0.0.1">仅本机</Radio.Button>
          <Radio.Button value="0.0.0.0">局域网</Radio.Button>
        </Radio.Group>
      </SettingItem>
      <SettingItem label="监听端口">
        <WebhookPortInput
          key={webhookPort}
          port={webhookPort}
          onSave={setWebhookPort}
          disabled={!webhookEnabled}
        />
      </SettingItem>
      <SettingItem
        label="鉴权 Token"
        tooltip="请求通过 Authorization: Bearer <Token> 头携带；重新生成后旧 Token 立即失效"
      >
        <div className="flex w-full gap-1">
          <Input.Password
            className="flex-1"
            value={webhookToken}
            readOnly
            visibilityToggle
            disabled={!webhookEnabled}
          />
          <Tooltip title="复制">
            <Button icon={<CopyOutlined />} disabled={!webhookEnabled} onClick={handleCopyToken} />
          </Tooltip>
          <Popconfirm
            title="重新生成 Token"
            description="旧 Token 将立即失效，调用方需要同步更新"
            okText="重新生成"
            cancelText="取消"
            onConfirm={handleRegenerate}
          >
            <Button icon={<ReloadOutlined />} disabled={!webhookEnabled} />
          </Popconfirm>
        </div>
      </SettingItem>
    </>
  );
}
