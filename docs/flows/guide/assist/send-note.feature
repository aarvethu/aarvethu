@flow:GUIDE-ASSIST-NOTE @role:guide @ui-verified
Feature: Send an assist note to a student
  As a guide I want to send a note in a student’s assisted application so that they know what to do next.

  Background:
    Given I am signed in as a guide and I open the "Assist" tab of the guide console

  Scenario: Guide sends an assist note
    Given I see "Assist access active" with the access window shown
    When I choose one of my "Active students"
    And I type my note in "Checklist, missing documents, notes for the student…"
    And I choose "Save document note"
    Then the note appears for the student in the assist workspace

  Scenario: Assist access has ended
    Given I see "No assist access window" or "Assist access expired"
    Then I cannot edit the application
    And the note box is not available

  Scenario: Guide cannot act for the student
    Then I see the limits "The student submits their own application.", "Only the student can submit.", "Only the student can accept an offer.", "Only the student can pay." and "Only the student can cancel."
    And I cannot submit, pay or accept offers on the student's behalf

  Scenario: Guide has no active students
    Then I see "No active students yet" with "Accept a guidance request to start an assist workspace."
