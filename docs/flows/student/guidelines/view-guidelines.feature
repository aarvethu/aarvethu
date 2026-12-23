@flow:STU-GUIDELINES-VIEW @role:student @ui-verified
Feature: Read student guidelines
  As a student I want to read the authoritative rules in one page so that I know what to expect from applications and fees.

  Background:
    Given I am signed in as a student and I open the "Guidelines" page

  Scenario: Student reads the guidelines
    Then I see the sections "Authoritative rules", "Application lifecycle" and "Fees, refunds & cancellations"
    And I see "Every application moves through these real statuses"
    And I see the published rules and policy links

  Scenario: Student follows a policy link
    When I choose a published policy link
    Then that policy page opens

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the "Guidelines" page
    Then I am asked to sign in as a student
