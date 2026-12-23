@flow:STU-APPLY-NEXT @role:student @ui-verified
Feature: Move through application steps
  As a student I want to move step by step through my application so that I can complete every part before paying.

  Background:
    Given I am signed in as a student and I am on the first step of an application to a verified college

  Scenario: Student moves from eligibility to details
    When I check my eligibility with "Check Eligibility" and see "You meet this course's criteria"
    And I move to the next step
    Then I see the course options to choose from
    And I pick the course I am applying to

  Scenario: Student does not meet the criteria
    When I see "You do not meet this course's criteria yet"
    Then I see the reasons listed
    And I can still go back and pick another course or college

  Scenario: Eligibility check fails
    Given eligibility cannot be checked
    Then I see "Could not check eligibility. Please try again."
    And I see "Checking…" while it tries

  Scenario: Student saves progress as a draft
    When I leave the form before finishing
    Then my answers are saved as a draft
    And the dashboard offers "Continue application"
