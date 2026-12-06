// Package student implements the student domain (6 tables: profiles, personal, academic, preferences, saved_colleges, compare_list).
// server-architecture.md §5.11.
package student

// StudentProfile mirrors student.student_profiles + personal + academic + preferences.
type StudentProfile struct {
	UserID            string         `json:"user_id"`
	Personal          PersonalInfo   `json:"personal"`
	Academic          AcademicInfo   `json:"academic"`
	Preferences       PreferenceInfo `json:"preferences"`
	PersonalUpdatedAt string         `json:"personal_updated_at,omitempty"`
}

type PersonalInfo struct {
	DOB      string `json:"dob,omitempty"`
	Gender   string `json:"gender,omitempty"`
	Address  string `json:"address,omitempty"`
	State    string `json:"state,omitempty"`
	District string `json:"district,omitempty"`
	City     string `json:"city,omitempty"`
	Pin      string `json:"pin,omitempty"`
}

type AcademicInfo struct {
	Tenth        string `json:"tenth,omitempty"`
	Twelfth      string `json:"twelfth,omitempty"`
	TenthYear    string `json:"tenth_year,omitempty"`
	TwelfthYear  string `json:"twelfth_year,omitempty"`
	Degree       string `json:"degree,omitempty"`
	EntranceExam string `json:"entrance_exam,omitempty"`
	Marks        string `json:"marks,omitempty"`
}

// ImportantDate mirrors system.important_dates (admin-curated platform
// reference calendar shown on the student dashboard "Important Dates" panel).
type ImportantDate struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	Category  string `json:"category,omitempty"`
	DueDate   string `json:"due_date"`
	Link      string `json:"link,omitempty"`
	SortOrder int    `json:"sort_order"`
}

type PreferenceInfo struct {
	CollegeID       string   `json:"college_id,omitempty"`
	Course          string   `json:"course,omitempty"`
	Stream          string   `json:"stream,omitempty"`
	Degree          string   `json:"degree,omitempty"`
	InterestCourse  string   `json:"interest_course,omitempty"`
	States          []string `json:"states,omitempty"`
	Cities          []string `json:"cities,omitempty"`
	Budget          string   `json:"budget,omitempty"`
	Hostel          string   `json:"hostel,omitempty"`
	StudyMode       string   `json:"study_mode,omitempty"`
	CareerInterests string   `json:"career_interests,omitempty"`
	// V4.0 Batch 1 questionnaire fields (migration 110). Numbers travel as
	// strings like the rest of this struct; the repository casts with NULLIF.
	Discipline    string `json:"discipline,omitempty"`
	AdmissionYear string `json:"admission_year,omitempty"`
	Qualification string `json:"qualification,omitempty"`
	Marks         string `json:"marks,omitempty"`
	EntranceExam  string `json:"entrance_exam,omitempty"`
	EntranceScore string `json:"entrance_score,omitempty"`
	District      string `json:"district,omitempty"`
	Transport     string `json:"transport,omitempty"`
}
