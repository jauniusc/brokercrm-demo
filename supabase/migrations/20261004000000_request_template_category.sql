-- Request templates were a flat, uncategorized list. The broker wants to
-- browse them by document type (see DOCUMENT_TEMPLATE_CATEGORIES in
-- src/app/dashboard/documents/document-template-constants.ts) instead of
-- scrolling one long list — add the category to group by, nullable so
-- existing templates just show up as "Nekategorizuota" until tidied up.
alter table public.request_templates
  add column category text;

create index request_templates_category_idx on public.request_templates (category);
