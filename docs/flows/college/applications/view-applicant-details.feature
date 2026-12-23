@flow:COLL-APPS-DETAILS @role:college @ui-verified
Feature: Open an applicant's details
  As a college partner I want to open an application to see the applicant details and history so that I can decide.

  Background:
    Given I am signed in as a college partner and I open the "Applications" tab of the college console

  Scenario: College opens an applicant
    When I choose "View details" on an application
    Then the student details open with the applications, "Application no.", "Admission no." and fees where present
    And I see "Latest activity"
    And I see the student code instead of any private internal identifier

  Scenario: Student has not filled a section
    Then that section shows "This student has not filled this section yet."

  Scenario: College asks for a correction instead of an offer
    When I choose "Request a correction" and send my request
    Then the request is sent to the student
