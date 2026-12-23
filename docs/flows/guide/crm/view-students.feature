@flow:GUIDE-CRM-VIEW @role:guide @ui-verified
Feature: View guided students
  As a guide I want to see my students and their stages so that I know what each one needs.

  Background:
    Given I am signed in as a guide and I open the "Students" tab of the guide console

  Scenario: Guide sees the student list
    Then I see all students with their name, stage and next follow-up
    And I see the "Today" list of follow-ups due
    And I see the stages "New", "Contacted", "Profile", "Forms", "Submitted", "Payment pending", "Locked", "Won" and "Lost"

  Scenario: Guide searches and filters
    When I type a student name or email in "Name or email"
    And I choose a phase in "Filter by phase" among "New", "Talking", "Applying", "Payment" and "Done"
    Then only matching students are shown

  Scenario: Nothing matches or no students yet
    Then I see "No students match that filter" with "Try a different name, email or phase."
    And when I have no students I see "No students yet"
    And when all follow-ups are done I see "Every open student is closed out. Nice work."

  Scenario: Guide opens one student
    When I choose a student
    Then I see "Student profile" with "Preferences", the student "Name", "Code" and "Status", and the guidance timeline
