@flow:LEARN-COURSE-SUBMIT @role:learning @ui-verified
Feature: Submit course for publication
  Background:
    Given I am signed in with the authorised learning role and open Courses

  Scenario: Eligible action
    When I fill programme, syllabus, batch, eligibility, mode, fee, certificate and refund terms
    Then a version enters moderation

  Scenario: Refusal or retry
    When fee arithmetic or required issuer fields are invalid
    Then the course stays draft

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
