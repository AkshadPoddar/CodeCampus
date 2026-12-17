export function DashboardProfile({ user }) {
  return <dl className="dashboard-profile">
    <div><dt>Name</dt><dd>{user.fullName}</dd></div>
    <div><dt>Email</dt><dd>{user.email}</dd></div>
    {user.college && <div><dt>College</dt><dd>{user.college}</dd></div>}
    {user.department && <div><dt>Department</dt><dd>{user.department}</dd></div>}
    {user.graduationYear && <div><dt>Graduation year</dt><dd>{user.graduationYear}</dd></div>}
  </dl>;
}
