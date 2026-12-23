@flow:ADM-COLLEGE-CORRECTION @role:admin @ui-verified
Feature: Request a correction from a college
  As a Super Admin I want to ask a college to fix its profile before going live.

  Background:
    Given I am signed in as a Super Admin and I open the "College Management" tab of the Admin console

  Scenario: Admin requests a correction
    When I choose "Request correction" on a submitted or under-verification college
    Then I see the "Request correction" dialog
    When I write the correction and confirm
    Then the note is sent to the college

  Scenario: No note is written
    When I confirm without a note
    Then the request is not sent

  Scenario: College is already verified
    Then "Request correction" is not offered
