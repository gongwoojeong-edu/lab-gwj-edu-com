# drizzle (migrations)

- Learning-scope RLS must evaluate the viewer once per statement (learning_viewer_unrestricted / learning_viewer_student_ids in initplans), never a per-row function such as can_read_learning_student(user_id); per-row checks made the approval queue take 10s+.
