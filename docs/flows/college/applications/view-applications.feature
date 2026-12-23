@flow:COLL-APPS-VIEW @role:college @ui-verified
Feature: View incoming applications
  As a college partner I want to see incoming applications so that I can review them.

  Background:
    Given I am signed in as a college partner and I open the "Applications" tab of the college console

  Scenario: College sees applications
    Then I see "Admissions pipeline" and the "Applications" tab
    And I see "Total applications", "Needs review", "Shortlisted" and "Offers & admissions"
    And each row shows the student, course and status
    And I see "Search student, course or status..." and "Sort applications" with "Latest first", "Oldest first" and "Student A–Z"

  Scenario: College searches applications
    When I type a student, course or status in "Search student, course or status..."
    Then only matching applications remain
    And when nothing matches I see "No matching applications" with "Try a different student, course, or status search."

  Scenario: No applications yet
    Then I see "No applications yet" with "Share your public profile to get discovered by students."
