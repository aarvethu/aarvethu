@flow:SUP-DISPUTE-RECOMMEND @role:support @ui-verified
Feature: Recommend a decision on a credit dispute
  As a support user I want to recommend how a student credit complaint should be settled so that an admin can decide.

  Background:
    Given I am signed in as a support user and I open the "Credit Disputes" tab of the support console

  Scenario: Support user recommends a resolution
    Then I see "Credit disputes" with "Support recommends; admin settles."
    And I see the open complaints, or "No open disputes" and "Student credit complaints appear here."
    When I choose "Recommend"
    And I write my recommendation and confirm
    Then the recommendation is recorded for the admin

  Scenario: No open disputes
    Then "Recommend" is not available

  Scenario: Recommendation fails
    Given the recommendation cannot be saved
    Then I see the reason in a message
    And the dispute stays open
