import { useEffect, useMemo, useState } from 'react';
import {
  Card, Switch, TimePicker, Input, Button, Table, Tag, Space, Typography,
  message, Tooltip, Statistic, Row, Col
} from 'antd';
import {
  PlayCircleOutlined, DownloadOutlined,
  DeleteOutlined, CheckCircleFilled, CloseCircleFilled, SyncOutlined,
  MailOutlined, InfoCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { backupAPI } from '../services/api';
import { Reveal } from '../components/ui/Reveal';
import TiltCard from '../components/ui/TiltCard';
import MorphButton from '../components/motion/MorphButton';
import HoldButton from '../components/motion/HoldButton';
import TapeReels from '../components/motion/TapeReels';
import { paginationConfig } from '../utils/pagination';
import TableSearch from '../components/ui/TableSearch';
import { matchesSearch, textSorter, numberSorter, dateSorter, filtersFrom } from '../utils/tableTools';

const { Text } = Typography;

function formatBytes(bytes) {
  if (!bytes) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0, n = bytes;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(1)} ${units[i]}`;
}

const STATUS_TAG = {
  success: <Tag icon={<CheckCircleFilled />} color="success">Success</Tag>,
  failed: <Tag icon={<CloseCircleFilled />} color="error">Failed</Tag>,
  running: <Tag icon={<SyncOutlined spin />} color="processing">Running</Tag>,
};

const EMAIL_STATUS_TAG = {
  sent: <Tag icon={<CheckCircleFilled />} color="success">Sent</Tag>,
  failed: <Tag icon={<CloseCircleFilled />} color="error">Failed</Tag>,
};

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function invalidRecipients(raw) {
  return String(raw || '').split(',').map(s => s.trim()).filter(Boolean).filter(e => !EMAIL_REGEX.test(e));
}

export default function BackupSettings() {
  const [settings, setSettings] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);

  async function fetchAll() {
    setLoading(true);
    try {
      const [s, h] = await Promise.all([backupAPI.getSettings(), backupAPI.history()]);
      setSettings(s.data);
      setHistory(h.data);
    } catch {
      message.error('Failed to load backup settings');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchAll(); }, []);

  async function handleSave() {
    if (settings.email_enabled) {
      const bad = invalidRecipients(settings.email_recipients);
      const hasAny = String(settings.email_recipients || '').trim().length > 0;
      if (!hasAny) { message.error('Add at least one email address to enable emailed backups.'); return false; }
      if (bad.length > 0) { message.error(`Not a valid email address: ${bad.join(', ')}`); return false; }
    }
    setSaving(true);
    try {
      const res = await backupAPI.updateSettings(settings);
      setSettings(res.data);
      message.success('Backup schedule saved');
      return true;
    } catch (e) {
      message.error(e.response?.data?.message || 'Failed to save settings');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleRunNow() {
    setRunning(true);
    try {
      const res = await backupAPI.runNow();
      message.success(`Backup completed — ${formatBytes(res.data.size)}`);
      fetchAll();
      return true;
    } catch (e) {
      message.error(e.response?.data?.message || 'Backup failed');
      return false;
    } finally {
      setRunning(false);
    }
  }

  async function handleDownload(filename) {
    try {
      await backupAPI.download(filename);
    } catch {
      message.error('Download failed');
    }
  }

  async function handleDelete(filename) {
    try {
      await backupAPI.delete(filename);
      message.success('Backup file removed');
      fetchAll();
    } catch {
      message.error('Failed to remove backup');
    }
  }

  const [historySearch, setHistorySearch] = useState('');
  const visibleHistory = useMemo(
    () => history.filter(h => matchesSearch(historySearch, h.filename, h.status, h.triggered_by)),
    [history, historySearch],
  );

  const columns = [
    { title: 'File', dataIndex: 'filename', ellipsis: true, sorter: textSorter('filename') },
    {
      title: 'Status', dataIndex: 'status', width: 110, render: v => STATUS_TAG[v] || v,
      filters: filtersFrom(history, 'status'), onFilter: (value, row) => row.status === value,
    },
    { title: 'Size', dataIndex: 'size_bytes', width: 100, sorter: numberSorter('size_bytes'), render: formatBytes },
    {
      title: 'Triggered', dataIndex: 'triggered_by', width: 100, render: v => <Tag>{v}</Tag>,
      filters: filtersFrom(history, 'triggered_by'), onFilter: (value, row) => row.triggered_by === value,
    },
    {
      title: 'Emailed', dataIndex: 'email_status', width: 100,
      filters: [{ text: 'Sent', value: 'sent' }, { text: 'Failed', value: 'failed' }, { text: 'Not emailed', value: '' }],
      onFilter: (value, row) => (row.email_status || '') === value,
      render: (v, row) => v ? (
        <Tooltip title={row.email_message}>{EMAIL_STATUS_TAG[v] || v}</Tooltip>
      ) : <Text type="secondary">—</Text>,
    },
    {
      title: 'Started', dataIndex: 'started_at', width: 190, defaultSortOrder: 'descend', sorter: dateSorter('started_at'),
      render: v => dayjs(v).format('DD-MMM-YYYY hh:mm:ss A'),
    },
    {
      title: 'Actions', width: 110, render: (_, row) => (
        <Space>
          {row.status === 'success' && (
            <Tooltip title="Download">
              <Button size="small" icon={<DownloadOutlined />} aria-label={`Download ${row.filename}`} title="Download" onClick={() => handleDownload(row.filename)} />
            </Tooltip>
          )}
          <HoldButton
            size="small" icon={<DeleteOutlined />} hint="Press and hold to remove this backup file"
            onConfirm={() => handleDelete(row.filename)}
          />
        </Space>
      )
    },
  ];

  const lastSuccess = history.find(h => h.status === 'success');

  return (
    <div style={{ width: '100%' }}>
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={16}>
          <Reveal>
            <TiltCard style={{ borderRadius: 10 }}>
              <Card size="small" loading={loading} title="Automatic Daily Backup" className="shadow-soft" style={{ borderRadius: 10 }}>
                {settings && (
                  <Space direction="vertical" size={20} style={{ width: '100%' }}>
                    <Space align="center" size={16}>
                      <Switch
                        aria-label="Automatic daily backup"
                        checked={!!settings.enabled}
                        onChange={v => setSettings({ ...settings, enabled: v })}
                      />
                      <Text>{settings.enabled ? 'Automatic backups are enabled' : 'Automatic backups are disabled'}</Text>
                    </Space>

                    <Space align="center" size={16} wrap>
                      <Text>Run every day at</Text>
                      <TimePicker
                        aria-label="Backup time"
                        value={dayjs().hour(settings.hour).minute(settings.minute)}
                        format="hh:mm A"
                        use12Hours
                        onChange={v => v && setSettings({ ...settings, hour: v.hour(), minute: v.minute() })}
                        disabled={!settings.enabled}
                      />
                    </Space>

                    <div style={{ borderTop: '1px solid #f0f0f0', paddingTop: 16, width: '100%' }}>
                      <Space align="center" size={16}>
                        <Switch
                          aria-label="Email each backup automatically"
                          checked={!!settings.email_enabled}
                          onChange={v => setSettings({ ...settings, email_enabled: v })}
                        />
                        <Text>
                          <MailOutlined style={{ marginRight: 6 }} />
                          Email each backup automatically
                        </Text>
                      </Space>
                      <div style={{ marginTop: 12 }}>
                        <Input
                          prefix={<MailOutlined style={{ color: '#bfbfbf' }} />}
                          aria-label="Backup email recipients"
                          placeholder="e.g. admin@rdc.in, jarjish@rdc.in"
                          value={settings.email_recipients || ''}
                          onChange={e => setSettings({ ...settings, email_recipients: e.target.value })}
                          disabled={!settings.email_enabled}
                        />
                        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 6 }}>
                          <InfoCircleOutlined style={{ marginRight: 4 }} />
                          Separate multiple addresses with commas. Sent as an attachment after every backup — scheduled or manual — so a copy always exists off this server.
                        </Text>
                      </div>
                    </div>

                    <MorphButton brand label="Save Schedule" busyLabel="Saving" doneLabel="Saved" disabled={saving} onRun={handleSave} />
                  </Space>
                )}
              </Card>
            </TiltCard>
          </Reveal>
        </Col>
        <Col xs={24} lg={8}>
          <Reveal delay={0.06}>
            <TiltCard style={{ height: '100%', borderRadius: 10 }}>
              <Card size="small" style={{ height: '100%', borderRadius: 10 }} className="shadow-soft">
                <Statistic title="Last successful backup"
                  value={lastSuccess ? dayjs(lastSuccess.started_at).fromNow?.() ?? dayjs(lastSuccess.started_at).format('DD-MMM hh:mm A') : 'None yet'}
                />
                <TapeReels
                  running={running || history[0]?.status === 'running'}
                  title="RDC ERP BACKUP"
                  detail={running ? 'Recording now…' : lastSuccess ? `${dayjs(lastSuccess.started_at).format('DD-MMM-YYYY hh:mm A')} · ${formatBytes(lastSuccess.size_bytes)}` : 'No backup yet'}
                />
                <MorphButton
                  brand variant="ghost" block icon={<PlayCircleOutlined />} label="Run Backup Now"
                  busyLabel="Backing up" doneLabel="Backed up" disabled={running} onRun={handleRunNow}
                  style={{ marginTop: 16 }}
                />
              </Card>
            </TiltCard>
          </Reveal>
        </Col>
      </Row>

      <Reveal delay={0.1}>
        <Card size="small" title="Backup History" style={{ marginTop: 16 }}>
          <TableSearch value={historySearch} onChange={setHistorySearch} placeholder="Search file name..." style={{ marginBottom: 10 }} />
          <Table
            rowKey="id" size="small" columns={columns} dataSource={visibleHistory} loading={loading}
            pagination={paginationConfig('backups', { defaultPageSize: 10 })}
            scroll={{ x: 'max-content' }}
          />
        </Card>
      </Reveal>
    </div>
  );
}
