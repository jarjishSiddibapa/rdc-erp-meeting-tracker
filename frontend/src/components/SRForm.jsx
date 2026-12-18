import { useEffect, useState } from 'react';
import { Modal, Form, Input, Select, AutoComplete, DatePicker, Button, Row, Col, Grid } from 'antd';
import dayjs from 'dayjs';
import { useAuth } from '../context/AuthContext';
import { srAPI, contactsAPI } from '../services/api';
import { usePersonOptionRender } from './motion/people';
import { PRIORITY_SELECT_OPTIONS } from './PriorityBadge';
import { srLabel } from '../utils/srLabel';

const { TextArea } = Input;
const { Option } = Select;

// Status options - Closed is excluded for non-admin in Add/Edit form;
// closure is done via the dedicated Close button (admin only)
const BASE_STATUSES = ['Open', 'In Progress', 'Pending', 'On Hold', 'Pending with User'];
const ALL_STATUSES = [...BASE_STATUSES, 'Closed'];

const SR_TYPES = ['Enhancement', 'Bug Fix', 'Configuration', 'Consultation', 'Development', 'Report', 'Integration', 'Other'];

function dateVal(v) { return v ? dayjs(v) : null; }
function fmtDate(v) { return v ? v.format('YYYY-MM-DD') : null; }

// Suggests values already used elsewhere in the app (for standardization - e.g. "Nagesh"
// instead of a mix of "Nagesh"/"nagesh "/"Nagesh K"), narrowed to matches as you type, but
// never blocks typing something new - antd's AutoComplete does exactly this out of the box.
function useDistinctOptions(category, field, open) {
  const [options, setOptions] = useState([]);
  useEffect(() => {
    if (!open) return;
    srAPI.distinctValues(category, field)
      .then(res => setOptions(res.data.map(v => ({ value: v }))))
      .catch(() => setOptions([]));
  }, [category, field, open]);
  return options;
}

function filterOption(inputValue, option) {
  return option.value.toLowerCase().includes(inputValue.toLowerCase());
}

// Pending With can now name more than one person — options come from the shared Contacts
// directory (Update Tasks > Pending-With Contacts) rather than raw historical text, since
// that's also where a reminder email will look up who to actually send to. Select mode="tags"
// still lets someone type a brand-new name that isn't in Contacts yet; it just won't have an
// email until an admin adds one.
function useContactOptions(open) {
  const [options, setOptions] = useState([]);
  useEffect(() => {
    if (!open) return;
    contactsAPI.list()
      .then(res => setOptions(res.data.map(c => ({ value: c.name, label: c.name }))))
      .catch(() => setOptions([]));
  }, [open]);
  return options;
}

export default function SRForm({ open, onClose, onSubmit, initialValues, category, loading }) {
  const [form] = Form.useForm();
  const { user } = useAuth();
  const isEdit = !!initialValues?.id;
  const isAdmin = user?.role === 'admin';
  const isDigitization = category === 'Digitization';
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.sm;

  const pendingWithOptions = useContactOptions(open);
  const renderPerson = usePersonOptionRender(open);
  const assignedToOptions = useDistinctOptions(category, 'assignedTo', open && !isDigitization);
  const createdByOptions = useDistinctOptions(category, 'createdByName', open && !isDigitization);
  const processOwnerOptions = useDistinctOptions(category, 'processOwner', open && isDigitization);

  useEffect(() => {
    if (!open) return;
    if (initialValues) {
      form.setFieldsValue({
        ...initialValues,
        creation_date: dateVal(initialValues.creation_date),
        expected_closure_date: dateVal(initialValues.expected_closure_date),
        target_date: dateVal(initialValues.target_date),
        pending_with: initialValues.pending_with
          ? initialValues.pending_with.split(',').map(s => s.trim()).filter(Boolean)
          : [],
      });
    } else {
      form.resetFields();
      form.setFieldsValue({ category, status: 'Open', creation_date: dayjs(), pending_with: [] });
    }
  }, [open, initialValues, category]);

  async function handleFinish(values) {
    const data = {
      ...values,
      creation_date: fmtDate(values.creation_date),
      expected_closure_date: fmtDate(values.expected_closure_date),
      target_date: fmtDate(values.target_date),
      // An empty Select gives undefined, which would be dropped from the request and so never clear a priority.
      priority: isDigitization ? undefined : (values.priority ?? null),
    };
    await onSubmit(data);
  }

  const statusOptions = isAdmin ? ALL_STATUSES : BASE_STATUSES;

  return (
    <Modal
      title={isEdit ? `Edit ${isDigitization ? 'Project' : 'SR'} - ${srLabel(initialValues)}` : `Add New ${isDigitization ? 'Project' : 'SR'}`}
      open={open}
      onCancel={onClose}
      footer={
        <div style={{ textAlign: 'right' }}>
          <Button onClick={onClose} style={{ marginRight: 8 }}>Cancel</Button>
          <Button type="primary" loading={loading} onClick={() => form.submit()}>
            {isEdit ? 'Save Changes' : `Add ${isDigitization ? 'Project' : 'SR'}`}
          </Button>
        </div>
      }
      width={isMobile ? '96%' : 680}
      style={isMobile ? undefined : { top: 20 }}
      styles={{
        // Same fix as SRDetail: cap the body relative to the real viewport so the footer
        // (Cancel/Save) never gets pushed below the fold on shorter browser windows -
        // only the field list scrolls, the buttons stay put.
        body: { maxHeight: isMobile ? 'calc(100vh - 180px)' : 'calc(100vh - 220px)', overflowY: 'auto', overflowX: 'hidden' },
      }}
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={handleFinish} style={{ marginTop: 16 }}>
        {/* Not user-editable - just needs to be a registered field so its value (set via
            setFieldsValue below) actually ends up in the submitted values. */}
        <Form.Item name="category" hidden>
          <Input type="hidden" />
        </Form.Item>
        <Row gutter={16}>
          {/* Projects are numbered by the app, so only an SR asks for a number. */}
          {!isDigitization && (
            <Col xs={24} sm={12}>
              <Form.Item name="sr_number" label="SR No." rules={[{ required: true, message: 'SR number is required' }]}>
                <Input placeholder="e.g. SR-2024-001" disabled={isEdit} />
              </Form.Item>
            </Col>
          )}
          <Col xs={24} sm={isDigitization ? 24 : 12}>
            <Form.Item name="status" label="Status" rules={[{ required: true }]}>
              <Select>
                {statusOptions.map(s => <Option key={s} value={s}>{s}</Option>)}
              </Select>
            </Form.Item>
          </Col>
        </Row>

        {/* ── SR fields ── */}
        {!isDigitization && (
          <>
            <Form.Item name="description" label="Description" rules={[{ required: true, message: 'Description is required' }]}>
              <TextArea rows={3} placeholder="Brief description of the SR" />
            </Form.Item>

            <Row gutter={16}>
              <Col xs={24} sm={8}>
                <Form.Item name="scope" label="Internal / External" rules={[{ required: true, message: 'Please select Internal or External' }]}>
                  <Select placeholder="Select scope">
                    <Option value="Internal">Internal</Option>
                    <Option value="External">External</Option>
                  </Select>
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="type" label="Type">
                  <Select allowClear placeholder="Select type">
                    {SR_TYPES.map(t => <Option key={t} value={t}>{t}</Option>)}
                  </Select>
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="created_by_name" label="Created By">
                  <AutoComplete
                    options={createdByOptions}
                    filterOption={filterOption}
                    placeholder="Who raised it"
                  />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item name="creation_date" label="Creation Date">
                  <DatePicker style={{ width: '100%' }} format="DD-MMM-YYYY" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="pending_with" label="Pending With">
                  <Select
                    mode="tags"
                    options={pendingWithOptions}
                    optionRender={renderPerson}
                    filterOption={filterOption}
                    placeholder="Team or person"
                    tokenSeparators={[',']}
                  />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col xs={24} sm={8}>
                <Form.Item name="priority" label="Priority">
                  <Select allowClear placeholder="Not set" options={PRIORITY_SELECT_OPTIONS} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="assigned_to" label="Assigned To">
                  <AutoComplete
                    options={assignedToOptions}
                    filterOption={filterOption}
                    placeholder="Vendor or team"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="expected_closure_date" label="Expected Closure Date">
                  <DatePicker style={{ width: '100%' }} format="DD-MMM-YYYY" />
                </Form.Item>
              </Col>
            </Row>
          </>
        )}

        {/* ── Digitization fields ── */}
        {isDigitization && (
          <>
            <Form.Item name="project_name" label="Project Name" rules={[{ required: true, message: 'Project Name is required' }]}>
              <Input placeholder="Name of the digitization project" />
            </Form.Item>

            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item name="process_owner" label="Process Owner">
                  <AutoComplete
                    options={processOwnerOptions}
                    filterOption={filterOption}
                    placeholder="Owner of the process / department"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="pending_with" label="Pending With">
                  <Select
                    mode="tags"
                    options={pendingWithOptions}
                    optionRender={renderPerson}
                    filterOption={filterOption}
                    placeholder="Team or person"
                    tokenSeparators={[',']}
                  />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item name="creation_date" label="Creation Date">
                  <DatePicker style={{ width: '100%' }} format="DD-MMM-YYYY" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="target_date" label="Target Date">
                  <DatePicker style={{ width: '100%' }} format="DD-MMM-YYYY" />
                </Form.Item>
              </Col>
            </Row>
          </>
        )}

      </Form>
    </Modal>
  );
}
