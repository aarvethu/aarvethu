@flow:COLL-EXTERNAL-SUBMIT @role:college @ui-verified
Feature: Submit an external admission
  As a college partner I want to record an admission that happened outside the platform so that the student record is complete.

  Background:
    Given I am signed in as a college partner and I open the "Admissions" tab of the college console

  Scenario: College submits an external admission
    When I choose the option to add an external admission
    And I fill the student details, course and admission details
    And I submit it
    Then the external admission appears for the student to confirm in "My Campus"

  Scenario: Required details are missing
    When I submit with a required field empty
    Then the admission is not saved
    And I see which field is missing

  Scenario: Student disputes the admission
    Given the student marks the admission as wrong in their "My Campus" page
    Then the admission is marked as disputed for my college to see
