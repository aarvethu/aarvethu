@flow:SUP-REVIEWS-MODERATE @role:support @ui-verified
Feature: Moderate a review
  As a support user I want to moderate a student review so that abusive or fake content is removed.

  Background:
    Given I am signed in as a support user and I open the "Reviews" tab of the support console

  Scenario: Support user moderates a review
    Then I see "Review moderation" with the student reviews
    When I choose the moderation action on a review and confirm
    Then the review is hidden from the college profile
    And the student is told the outcome

  Scenario: No reviews to moderate
    Then the list is empty and no error is shown

  Scenario: Action fails
    Given the moderation cannot be saved
    Then I see the reason in a message
    And the review stays visible
