@flow:STU-DASH-MY-CAMPUS @role:student @ui-verified
Feature: Open the My Campus card
  As a student I want to open the My Campus area from my dashboard so that I can see guide-recorded admissions and digital documents.

  Background:
    Given I am signed in as a student and I open the "Dashboard"

  Scenario: Student opens My Campus from the dashboard
    When I scroll to "Student Modules"
    And I choose the "My Campus" module
    Then the "My Campus" page opens
    And I see my external admissions, in-transit documents and verified admissions

  Scenario: A module is not open yet
    Given a student module is not launched
    Then its card shows "Coming soon"
    And choosing it does not open a page

  Scenario: Student has no campus records
    Given I have no guide-recorded admissions or in-transit documents
    Then the My Campus page has nothing to list
    And no error is shown
