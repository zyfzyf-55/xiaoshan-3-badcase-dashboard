# 正式数据库建议

## users

- `id`：主键
- `account_id`：登录系统返回的唯一账号标识，唯一索引
- `display_name`：中文名
- `is_active`：是否启用
- `first_seen_at`
- `last_login_at`
- `created_at`
- `updated_at`

## projects

- `id`
- `name`：唯一
- `is_active`
- `created_by`：关联 users
- `created_at`
- `updated_at`
- `deleted_at`：软删除

## issues

- `id`
- `type`：badcase / 需求
- `title`
- `description`：可空
- `project_id`
- `priority`：P0 / P1 / P2
- `submitter_id`
- `ddl`：必填日期
- `progress`：0–100
- `status`：待分配 / 开发中 / 已完成
- `progress_text`
- `created_at`
- `updated_at`
- `deleted_at`

## issue_assignees

- `issue_id`
- `user_id`
- `assigned_by`
- `assigned_at`
- 复合唯一索引：`issue_id + user_id`

## attachments

- `id`
- `issue_id`
- `kind`：file / image / link
- `name`
- `url`
- `mime_type`
- `size`
- `uploaded_by`
- `created_at`

## comments

- `id`
- `issue_id`
- `author_id`
- `content`
- `created_at`

## activities

- `id`
- `issue_id`
- `actor_id`
- `action_type`
- `action_text`
- `metadata`
- `created_at`

## 约束与索引

- `users.account_id` 唯一。
- `projects.name` 在未删除记录中唯一。
- `issues.progress` 限制在 0–100。
- `issues.type`、`priority`、`status` 使用受约束枚举值。
- `issues.ddl` 非空。
- 为事项的 `project_id`、`submitter_id`、`ddl`、`priority`、`status`、`created_at` 建索引。
- 为 `issue_assignees.user_id` 和 `activities.created_at` 建索引。
- 服务端保存进度时同步计算状态，不能只依赖前端展示。

