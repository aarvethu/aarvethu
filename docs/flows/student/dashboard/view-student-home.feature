@flow:STU-DASH-VIEW @role:student @ui-verified
Feature: View the student dashboard
  As a student I want one home screen that shows my progress so that I know what to do next.

  Background:
    Given I am signed in as a student and I open the "Dashboard"

  Scenario: Student sees their dashboard
    Then I see "Active Applications" with a count and "View all"
    And I see "Saved Colleges" with a count and "Browse"
    And I see "Offers Received" with a count and "View details"
    And I see "Profile Completeness" with the completion ring and "Complete now"
    And I see "Your Journey" with "Track your admission progress" and its steps
    And I see "Student Modules" with "Everything your AARVETHU student account unlocks"

  Scenario: Student has no activity yet
    Then I see "No applications yet" with "Start an application to track it here."
    And I see "Explore colleges"
    And under "Top-rated colleges" I see "No colleges to recommend yet." when none are available

  Scenario: Student sees their applications and dates
    Then I see "Your Applications" with "View all →"
    And I see "Continue application" when a draft is waiting
    And I see "Key dates" with upcoming deadlines

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the "Dashboard"
    Then I am asked to sign in as a student
