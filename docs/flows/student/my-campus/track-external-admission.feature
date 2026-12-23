@flow:STU-EXTERNAL-TRACK @role:student @ui-verified
Feature: Track an external admission or certificate return
  As a student I want to track admissions a guide recorded for me and any original certificates held by a college so that nothing is lost.

  Background:
    Given I am signed in as a student and I open the "My Campus" page

  Scenario: Student confirms a guide-recorded admission
    Then I see the status "Admitted" showing "Enrolled — campus guides are in your college profile."
    And under "External admission claim" I see "Confirm link" and "Wrong link"
    When I choose "Confirm link"
    Then the admission is confirmed and appears under "Verified admissions"
    And I see "Guide-recorded admissions verified by AARVETHU."

  Scenario: Student disputes a guide-recorded admission
    When I choose "Wrong link"
    Then I can type a reason in "Why is this the wrong admission? (optional)"
    And after I send it, the admission is marked as disputed

  Scenario: Student sees certificate returns
    Then under "Certificate returns" I see "Track originals held or returned."
    And each document shows its current status
    And when there are none I see "No documents in transit" with "Returns appear once recorded."

  Scenario: Student has nothing recorded
    Given I have no guide-recorded admissions
    Then the "External admission claim" list is empty and no error is shown
